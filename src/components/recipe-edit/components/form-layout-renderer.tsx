"use client";

import { useState, type ReactNode } from "react";
import { MessageSquare, NotebookPen } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ChatInterface } from "@/components/chat/chat-interface";
import type { ConversationStore } from "@/lib/conversation-store";
import { cn } from "@/lib/utils";
import type { Recipe, RecipeInput } from "@/types/recipe";

interface FormLayoutRendererProps {
  includeChat: boolean;
  recipe: Recipe;
  memoizedFormState: RecipeInput;
  onAIRecipeUpdate: (aiRecipeData: unknown) => void;
  mainSections: ReactNode;
  extraSections: ReactNode;
  actionBar: ReactNode;
  conversationId?: string;
  conversationStore?: ConversationStore;
  conversationGreetingContext?: string;
  enableChatReset?: boolean;
}

type Tab = "chat" | "form";

/**
 * With the assistant: chat and form side by side, or as two tabs when there is
 * no room. Without it: the form in two columns.
 */
export function FormLayoutRenderer({
  includeChat,
  recipe,
  memoizedFormState,
  onAIRecipeUpdate,
  mainSections,
  extraSections,
  actionBar,
  conversationId,
  conversationStore,
  conversationGreetingContext,
  enableChatReset = false,
}: FormLayoutRendererProps) {
  const t = useTranslations("recipeForm");
  const [tab, setTab] = useState<Tab>("chat");

  if (!includeChat) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-2 lg:gap-8">
          <div className="min-w-0 space-y-4 sm:space-y-6">{mainSections}</div>
          <div className="min-w-0 space-y-4 sm:space-y-6">{extraSections}</div>
        </div>
        {actionBar}
      </div>
    );
  }

  const handleRecipeGenerated = (aiRecipeData: unknown) => {
    onAIRecipeUpdate(aiRecipeData);
    // On a phone the form is on the other tab, so show what happened
    if (window.matchMedia?.("(max-width: 1023px)").matches) {
      setTab("form");
      window.scrollTo({ top: 0 });
      toast.success(t("filledByAssistant"));
    }
  };

  const tabs = [
    { id: "chat", label: t("tabAssistant"), icon: MessageSquare },
    { id: "form", label: t("tabForm"), icon: NotebookPen },
  ] as const;

  return (
    <div>
      <div
        role="group"
        aria-label={t("entryMethod")}
        className="mb-4 grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 lg:hidden"
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-slot="entry-method"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/60",
              tab === id
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* Both stay mounted, so switching never loses a message or an edit */}
      <div className="lg:grid lg:grid-cols-12 lg:gap-8">
        <div
          className={cn(
            "min-w-0 lg:col-span-5",
            tab !== "chat" && "max-lg:hidden"
          )}
        >
          <div className="lg:sticky lg:top-6">
            <ChatInterface
              selectedRecipe={recipe}
              onRecipeGenerated={handleRecipeGenerated}
              currentFormState={memoizedFormState}
              isDesktopSidebar
              conversationId={conversationId}
              conversationStore={conversationStore}
              greetingContext={conversationGreetingContext}
              enableManualReset={enableChatReset}
            />
          </div>
        </div>
        <div
          className={cn(
            "min-w-0 space-y-4 sm:space-y-6 lg:col-span-7",
            tab !== "form" && "max-lg:hidden"
          )}
        >
          {mainSections}
          {extraSections}
          {actionBar}
        </div>
      </div>
    </div>
  );
}
