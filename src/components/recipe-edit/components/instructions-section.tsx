"use client";

import { useRef, useEffect, useCallback } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslations } from "next-intl";

interface InstructionsSectionProps {
  description: string;
  onDescriptionChange: (description: string) => void;
  loading?: boolean;
}

export function InstructionsSection({
  description,
  onDescriptionChange,
  loading = false,
}: InstructionsSectionProps) {
  const t = useTranslations("recipeForm");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const autoResizeTextarea = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      const currentHeight = textarea.clientHeight;
      const scrollHeight = textarea.scrollHeight;
      
      if (scrollHeight > currentHeight) {
        textarea.style.height = scrollHeight + "px";
      } else if (scrollHeight < currentHeight) {
        textarea.style.height = Math.max(160, scrollHeight) + "px";
      }
    }
  }, []);

  useEffect(() => {
    autoResizeTextarea();
  }, [description, autoResizeTextarea]);

  const handleDescriptionChange = (value: string) => {
    onDescriptionChange(value);
    setTimeout(autoResizeTextarea, 0);
  };

  return (
    <Card className="max-sm:py-4">
      <CardContent className="max-sm:px-4">
        <h2 className="mb-1 text-lg font-semibold">
          <label htmlFor="description">{t("instructions")}</label>
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          {t("instructionsHelper")}
        </p>
        <div className="space-y-2">
          <Textarea
            ref={textareaRef}
            id="description"
            data-required
            value={description}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            placeholder={t("descriptionPlaceholder")}
            className="min-h-[160px] max-h-[80vh] resize-none overflow-y-auto md:text-base"
            disabled={loading}
          />
        </div>
      </CardContent>
    </Card>
  );
}
