import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { usageTrackingService } from "@/lib/usage-tracking-service";
import { parseBody, ScrapeRecipeBodySchema } from "@/lib/request-schemas";
import {
  checkScrapeRateLimit,
  normalizeScrapeUrl,
  scrapeRecipeUrl,
} from "@/lib/scrape-recipe-service";

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();

  if (authResult instanceof Response) {
    return authResult;
  }

  const { user } = authResult;

  try {
    // Check rate limiting using user's authenticated session (more secure)
    const rateLimitCheck = await checkScrapeRateLimit(user.id);
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Rate limit exceeded. Try again in ${rateLimitCheck.retryAfter} seconds.`,
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Reset": new Date(
              rateLimitCheck.resetTime,
            ).toISOString(),
            "Retry-After": rateLimitCheck.retryAfter.toString(),
          },
        },
      );
    }

    const parsed = parseBody(ScrapeRecipeBodySchema, await request.json());
    if (!parsed.success) return parsed.error;

    // Validate the URL (including empty string) and remove tracking parameters
    const normalizedUrl = normalizeScrapeUrl(parsed.data.url);
    if (!normalizedUrl) {
      return NextResponse.json(
        { success: false, error: "Invalid URL format" },
        { status: 400 },
      );
    }

    // Log the scraping attempt for monitoring
    console.log(
      `🔍 [Recipe Scraper] Attempting to scrape: ${normalizedUrl} for user ${user.id}`,
    );

    // Perform the scraping
    const scrapeResult = await scrapeRecipeUrl(normalizedUrl);

    // Log usage for monitoring (treating scraping as a lightweight operation)
    const usageLog = await usageTrackingService.logUsage(
      user.id,
      "/api/scrape-recipe",
      {
        model: "scraper",
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      },
    );

    if (!usageLog.success) {
      console.warn("🟡 [Scraper] Failed to log usage:", usageLog.error);
    }

    if (!scrapeResult.success) {
      console.warn(
        `🟡 [Recipe Scraper] Failed to scrape ${normalizedUrl}: ${scrapeResult.error}`,
      );
      return NextResponse.json(scrapeResult, { status: 422 });
    }

    console.log(
      `✅ [Recipe Scraper] Successfully scraped recipe from ${normalizedUrl} using ${scrapeResult.data.source}`,
    );

    return NextResponse.json(scrapeResult);
  } catch (error) {
    console.error("🔴 [Recipe Scraper] API error:", error);

    // Handle specific error types
    if (error instanceof Error) {
      if (
        error.message.includes("timeout") ||
        error.message.includes("TIMEOUT")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Request timeout - the website took too long to respond",
          },
          { status: 408 },
        );
      }

      if (error.message.includes("fetch")) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Failed to fetch the webpage. Please check the URL and try again.",
          },
          { status: 502 },
        );
      }

      if (error.message.includes("too large")) {
        return NextResponse.json(
          { success: false, error: "The webpage is too large to process" },
          { status: 413 },
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: "Internal server error while scraping recipe",
      },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json(
    { error: "Method not allowed. Use POST to scrape a recipe." },
    { status: 405 },
  );
}
