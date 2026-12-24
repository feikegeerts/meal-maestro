import { createChatCompletion, type OpenAIUsageData } from "./openai-service";
import { usageTrackingService } from "./usage-tracking-service";
import { usageLimitService, MonthlySpendLimitError } from "./usage-limit-service";
import { MONTHLY_SPEND_CAP_USD } from "@/config/usage-limits";
import {
  ConversationBuilder,
  ChatMessage,
  ChatContext,
} from "./conversation-builder";
import {
  FunctionCallProcessor,
  FunctionCallResult,
} from "./function-call-processor";
import { ChatResponseFormatter, ChatResponse } from "./chat-response-formatter";
import { db } from "@/db";
import { userProfiles, customUnits } from "@/db/schema";
import { eq, asc } from "drizzle-orm";

// Custom units cache to avoid per-request DB queries
interface CustomUnitsCache {
  units: string[];
  timestamp: number;
}

class CustomUnitsCacheManager {
  private cache = new Map<string, CustomUnitsCache>();
  private readonly TTL_MS = 5 * 60 * 1000; // 5 minutes

  get(userId: string): string[] | null {
    const cached = this.cache.get(userId);
    if (!cached) return null;

    // Check if cache is expired
    if (Date.now() - cached.timestamp > this.TTL_MS) {
      this.cache.delete(userId);
      return null;
    }

    return cached.units;
  }

  set(userId: string, units: string[]): void {
    this.cache.set(userId, {
      units: [...units], // Create a copy to avoid mutations
      timestamp: Date.now(),
    });
  }

  clear(userId: string): void {
    this.cache.delete(userId);
  }

  // Cleanup expired entries periodically
  cleanup(): void {
    const now = Date.now();
    for (const [userId, cached] of this.cache.entries()) {
      if (now - cached.timestamp > this.TTL_MS) {
        this.cache.delete(userId);
      }
    }
  }
}

const customUnitsCache = new CustomUnitsCacheManager();

// Run cleanup every 10 minutes to prevent memory leaks
setInterval(() => {
  customUnitsCache.cleanup();
}, 10 * 60 * 1000);

export interface ChatRequest {
  message: string;
  conversation_history?: ChatMessage[];
  images?: string[]; // Base64 encoded images
  locale?: string;
  context?: ChatContext;
}

export class RecipeChatService {
  // Static method to clear custom units cache (for when units are updated)
  static clearCustomUnitsCache(userId: string): void {
    customUnitsCache.clear(userId);
  }
  private userId: string;
  private locale: string;
  private conversationBuilder?: ConversationBuilder;
  private functionCallProcessor?: FunctionCallProcessor;
  private responseFormatter: ChatResponseFormatter;
  private messages: Record<string, unknown>;
  private unitPreference?: string;
  private customUnitsData: string[] = [];

  constructor(userId: string, locale: string = "en") {
    this.userId = userId;
    this.locale = locale;
    this.responseFormatter = new ChatResponseFormatter(locale);
    this.messages = this.loadMessages(locale);
  }

  private async initializeConversationBuilder(): Promise<void> {
    if (this.conversationBuilder) {
      return; // Already initialized
    }

    let unitPreference = "traditional-metric"; // Default
    let userCustomUnits: string[] = [];

    try {
      const [profile] = await db
        .select({ unitSystemPreference: userProfiles.unitSystemPreference })
        .from(userProfiles)
        .where(eq(userProfiles.id, this.userId))
        .limit(1);

      if (profile?.unitSystemPreference) {
        unitPreference = profile.unitSystemPreference;
      }

      // Fetch custom units for user (with caching to avoid per-request DB hits)
      const cachedCustomUnits = customUnitsCache.get(this.userId);
      if (cachedCustomUnits !== null) {
        userCustomUnits = cachedCustomUnits;
      } else {
        try {
          const unitsData = await db
            .select({ unitName: customUnits.unitName })
            .from(customUnits)
            .where(eq(customUnits.userId, this.userId))
            .orderBy(asc(customUnits.unitName));

          userCustomUnits = unitsData
            .map((u) => u.unitName?.trim())
            .filter((u): u is string => Boolean(u))
            .filter((u) => u.length > 0 && u.length <= 20)
            .filter((u) => /^[a-zA-Z0-9\s\-.]+$/.test(u))
            .slice(0, 25);

          customUnitsCache.set(this.userId, userCustomUnits);
        } catch (cuErr) {
          console.error(
            "[RecipeChatService] Failed to fetch custom units:",
            cuErr instanceof Error ? cuErr.message : cuErr,
          );
          userCustomUnits = [];
          customUnitsCache.set(this.userId, userCustomUnits);
        }
      }
    } catch (profileErr) {
      console.error(
        "[RecipeChatService] Failed to fetch user profile:",
        profileErr instanceof Error ? profileErr.message : profileErr,
      );
    }

    this.unitPreference = unitPreference;
    this.customUnitsData = userCustomUnits;
    this.conversationBuilder = new ConversationBuilder(
      this.locale,
      unitPreference,
      userCustomUnits,
    );
    this.functionCallProcessor = new FunctionCallProcessor(
      this.locale,
      unitPreference,
      userCustomUnits,
      () => usageLimitService.assertWithinMonthlyLimit(this.userId),
      (usage) => this.trackUsage(usage),
    );
  }

  /** Log the cost of one completion; every OpenAI call must pass through here. */
  private async trackUsage(usage: OpenAIUsageData) {
    const usageLog = await usageTrackingService.logUsage(
      this.userId,
      "/api/recipes/chat",
      usage
    );

    if (!usageLog.success) {
      console.warn(
        "🟡 [RecipeChatService] Failed to log usage:",
        usageLog.error
      );
    }

    return usageLog;
  }

  private loadMessages(locale: string): Record<string, unknown> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const messagesModule = require(`../messages/${locale}`) as {
        default: Record<string, unknown>;
      };
      const messages = messagesModule.default;
      const safeMessages = Object.create(null);
      for (const key in messages) {
        if (Object.prototype.hasOwnProperty.call(messages, key)) {
          safeMessages[key] = messages[key];
        }
      }
      return safeMessages;
    } catch {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const messagesModule = require(`../messages/en`) as {
        default: Record<string, unknown>;
      };
      const messages = messagesModule.default;
      const safeMessages = Object.create(null);
      for (const key in messages) {
        if (Object.prototype.hasOwnProperty.call(messages, key)) {
          safeMessages[key] = messages[key];
        }
      }
      return safeMessages;
    }
  }

  private t(key: string): string {
    const keys = key.split(".");
    let value: unknown = this.messages;

    for (const k of keys) {
      // Skip dangerous keys that could lead to prototype pollution
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        continue;
      }

      if (
        value &&
        typeof value === "object" &&
        value !== null &&
        Object.hasOwn(value, k)
      ) {
        // Use a safe property access that avoids prototype pollution
        const safeValue = value as Record<string, unknown>;
        const descriptor = Object.getOwnPropertyDescriptor(safeValue, k);
        if (descriptor && descriptor.value !== undefined) {
          value = descriptor.value;
        } else {
          return key;
        }
      } else {
        return key;
      }
    }

    return typeof value === "string" ? value : key;
  }

  static detectLocale(request: Request, bodyLocale?: string): string {
    // The language chosen in the app wins over the browser's preferences
    if (bodyLocale === "nl" || bodyLocale === "en") return bodyLocale;

    const acceptLanguage = request.headers.get("accept-language") || "";
    const isNl = acceptLanguage.includes("nl") || request.url.includes("/nl/");
    return isNl ? "nl" : "en";
  }

  static detectMixedRequest(message: string): {
    hasUrl: boolean;
    hasAdditionalContent: boolean;
    additionalContent: string;
  } {
    const urlRegex = /https?:\/\/[^\s]+/gi;
    const urls = message.match(urlRegex) || [];
    const hasUrl = urls.length > 0;

    if (!hasUrl) {
      return {
        hasUrl: false,
        hasAdditionalContent: false,
        additionalContent: "",
      };
    }

    // Remove URLs from message to get additional content
    let additionalContent = message;
    urls.forEach((url) => {
      additionalContent = additionalContent.replace(url, "");
    });

    // Clean up additional content (remove extra spaces, common connectors)
    additionalContent = additionalContent
      .replace(/\s+/g, " ") // normalize whitespace
      .replace(/^[,;.!?\s]+|[,;.!?\s]+$/g, "") // trim punctuation and spaces
      .trim();

    // Check if there's meaningful additional content (more than just connectors)
    const meaningfulContentRegex = /\w{3,}/; // At least one word with 3+ characters
    const hasAdditionalContent =
      additionalContent.length > 0 &&
      meaningfulContentRegex.test(additionalContent);

    return { hasUrl, hasAdditionalContent, additionalContent };
  }

  async processMessage(request: ChatRequest): Promise<ChatResponse> {
    const { message, conversation_history = [], images, context } = request;

    // Initialize conversation builder with user preferences
    await this.initializeConversationBuilder();

    // Require either a message or images
    if (
      (!message || message.trim().length === 0) &&
      (!images || images.length === 0)
    ) {
      throw new Error("Message or images are required");
    }

    // Build conversation messages with optional images
    if (!this.conversationBuilder) {
      throw new Error("Failed to initialize conversation builder");
    }

    const chatMessages = this.conversationBuilder.buildMessages(
      message,
      conversation_history,
      context,
      images
    );

    // Create completion with function calling and usage tracking
    await usageLimitService.assertWithinMonthlyLimit(this.userId);

    const { completion, usage } = await createChatCompletion(
      chatMessages,
      FunctionCallProcessor.getAvailableFunctions(
        this.unitPreference,
        this.customUnitsData
      )
    );

    // Log usage for cost tracking and outlier detection
    const usageLog = await this.trackUsage(usage);

    if (usageLog.success && usageLog.limitReached) {
      throw new MonthlySpendLimitError(
        MONTHLY_SPEND_CAP_USD,
        usageLog.summary?.totalCost ?? usageLog.cost ?? MONTHLY_SPEND_CAP_USD
      );
    }

    let functionResult: FunctionCallResult | null = null;
    let responseContent = completion.choices[0].message.content;

    // Handle function call if present
    if (completion.choices[0].message.tool_calls) {
      const toolCall = completion.choices[0].message.tool_calls[0];

      // The follow-up prompt says the form is already filled in, which is not
      // known yet for a URL; extracting one produces its own reply.
      const isUrlExtraction =
        toolCall.type === "function" &&
        toolCall.function.name === "extract_recipe_from_url";

      // TWO-CALL PATTERN: If OpenAI returned null content with function call, make second call immediately
      if (!responseContent && !isUrlExtraction) {
        try {
          const followUpPrompt = this.t("chat.standardFollowUp").replace(
            "{message}",
            message
          );

          const followUpMessages = [
            ...chatMessages,
            {
              role: "user" as const,
              content: followUpPrompt,
            },
          ];

          await usageLimitService.assertWithinMonthlyLimit(this.userId);

          const { completion: secondCompletion, usage: secondUsage } =
            await createChatCompletion(followUpMessages, [], "none");
          await this.trackUsage(secondUsage);

          responseContent = secondCompletion.choices[0].message.content;
        } catch (error) {
          console.error(
            "🔴 [RecipeChatService] Second API call failed:",
            error
          );
          responseContent = null;
        }
      }

      if (!this.functionCallProcessor) {
        throw new Error("Function call processor not initialized");
      }

      const functionCallResult =
        await this.functionCallProcessor.processFunctionCall(
          toolCall,
          chatMessages,
          responseContent,
          message
        );

      functionResult = functionCallResult.functionResult;

      // Use function call response content if provided (this will be from two-call or fallback)
      if (functionCallResult.responseContent !== null) {
        responseContent = functionCallResult.responseContent;
      }

      // MIXED REQUEST PATTERN: Check if this is a URL + question after function processing
      const mixedRequest = RecipeChatService.detectMixedRequest(message);
      if (mixedRequest.hasUrl && mixedRequest.hasAdditionalContent) {
        try {
          const followUpPrompt = this.t("chat.mixedRequestFollowUp")
            .replace("{message}", message)
            .replace("{additionalContent}", mixedRequest.additionalContent);

          const followUpMessages = [
            ...chatMessages,
            {
              role: "user" as const,
              content: followUpPrompt,
            },
          ];

          await usageLimitService.assertWithinMonthlyLimit(this.userId);

          const { completion: secondCompletion, usage: secondUsage } =
            await createChatCompletion(followUpMessages, [], "none");
          await this.trackUsage(secondUsage);

          // Combine the function result response with the follow-up response
          const followUpContent = secondCompletion.choices[0].message.content;
          if (followUpContent) {
            responseContent = `${responseContent}\n\n${followUpContent}`;
          }
        } catch (error) {
          console.error(
            "🔴 [RecipeChatService] Mixed request follow-up failed:",
            error
          );
        }
      }
    }

    // Update conversation history
    const updatedHistory = this.conversationBuilder.updateConversationHistory(
      conversation_history,
      message,
      responseContent || ""
    );

    // Format and return response
    const finalResponse = await this.responseFormatter.formatResponse(
      responseContent,
      updatedHistory,
      functionResult
    );

    return finalResponse;
  }
}
