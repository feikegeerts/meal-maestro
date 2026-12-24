"use client";

import { cn } from "@/lib/utils";

interface FilterChipProps {
  label: string;
  /** Number of recipes behind the chip; without any it cannot be chosen. */
  count?: number;
  pressed: boolean;
  onToggle: () => void;
  className?: string;
}

export function FilterChip({
  label,
  count,
  pressed,
  onToggle,
  className,
}: FilterChipProps) {
  return (
    <button
      type="button"
      data-slot="filter-chip"
      aria-pressed={pressed}
      disabled={count === 0 && !pressed}
      onClick={onToggle}
      className={cn(
        "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-45",
        pressed
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : "bg-card text-card-foreground enabled:hover:bg-accent",
        className
      )}
    >
      {label}
      {count !== undefined && (
        <span
          className={cn(
            "text-xs font-normal tabular-nums",
            pressed ? "text-primary-foreground" : "text-muted-foreground"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
