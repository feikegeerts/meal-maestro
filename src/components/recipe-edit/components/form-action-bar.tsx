"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface FormActionBarProps {
  errors: string[];
  saveLabel: string;
  loading: boolean;
  onSave: () => void;
  onCancel?: () => void;
}

/** Keeps saving, and what still stands in the way of it, within reach. */
export function FormActionBar({
  errors,
  saveLabel,
  loading,
  onSave,
  onCancel,
}: FormActionBarProps) {
  const t = useTranslations("recipeForm");

  return (
    <div className="sticky bottom-0 z-20 -mx-4 space-y-3 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-card-foreground shadow-[0_-4px_16px_oklch(0_0_0/0.08)] lg:mx-0 lg:rounded-t-xl lg:border-x">
      {errors.length > 0 && (
        <Alert variant="destructive" className="py-2.5">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>{t("validationErrors.title")}</AlertTitle>
          <AlertDescription>
            <ul className="space-y-0.5">
              {errors.map((error) => (
                <li key={error} className="mb-0">
                  {error}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <div className="flex gap-3 sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:min-w-32"
          disabled={loading}
          onClick={onCancel}
        >
          {t("cancel")}
        </Button>
        <Button
          type="button"
          className="h-11 flex-1 sm:max-w-64"
          disabled={loading}
          onClick={onSave}
        >
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {loading ? t("saving") : saveLabel}
        </Button>
      </div>
    </div>
  );
}
