"use client";

import * as React from "react";
import { ChevronDown, Utensils } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { DateSelectionPopover } from "@/components/ui/date-selection-popover";
import { cn } from "@/lib/utils";

interface MarkAsEatenSplitButtonProps {
  onMarkAsEatenToday: () => void;
  onMarkAsEatenOnDate: (date: Date) => void;
  disabled?: boolean;
  className?: string;
}

export function MarkAsEatenSplitButton({
  onMarkAsEatenToday,
  onMarkAsEatenOnDate,
  disabled = false,
  className,
}: MarkAsEatenSplitButtonProps) {
  const t = useTranslations("recipes");

  return (
    <div className={cn("flex", className)}>
      <Button
        onClick={onMarkAsEatenToday}
        disabled={disabled}
        variant="default"
        className="h-10 rounded-r-none border-r-0 max-sm:px-2.5!"
      >
        <Utensils aria-hidden="true" />
        {t("markAsEatenDetail")}
      </Button>

      <DateSelectionPopover
        onDateSelect={onMarkAsEatenOnDate}
        disabled={disabled}
        customTrigger={
          <Button
            variant="default"
            size="default"
            className="h-10 rounded-l-none border-l border-primary-foreground/20 px-2"
            disabled={disabled}
            aria-label={t("markAsEatenOnDate")}
          >
            <ChevronDown aria-hidden="true" />
          </Button>
        }
      />
    </div>
  );
}