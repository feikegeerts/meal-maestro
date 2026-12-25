"use client";

import { useState } from "react";
import { CookingPot } from "lucide-react";
import { useTranslations } from "next-intl";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { cn } from "@/lib/utils";

/** Optional mode for at the stove: screen stays on, tap to check things off. */
export function useCookMode() {
  const [isOn, setIsOn] = useState(false);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const keepsScreenOn = useWakeLock(isOn);

  return {
    isOn,
    keepsScreenOn,
    toggle: () => {
      setIsOn((value) => !value);
      setDone(new Set());
    },
    isDone: (key: string) => done.has(key),
    toggleDone: (key: string) =>
      setDone((current) => {
        const next = new Set(current);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
  };
}

export type CookMode = ReturnType<typeof useCookMode>;

export function CookModeSwitch({ cookMode }: { cookMode: CookMode }) {
  const t = useTranslations("recipes.cookMode");

  return (
    <button
      type="button"
      role="switch"
      aria-checked={cookMode.isOn}
      data-slot="cook-mode"
      onClick={cookMode.toggle}
      className={cn(
        "mb-4 flex min-h-11 w-full lg:w-fit lg:min-w-80 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/60 print:hidden",
        cookMode.isOn ? "border-primary/40 bg-primary/10" : "hover:bg-muted/50"
      )}
    >
      <CookingPot className="size-5 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="font-medium">{t("title")}</span>
        {cookMode.isOn && (
          <span className="block text-xs leading-relaxed text-muted-foreground">
            {cookMode.keepsScreenOn && `${t("screenOn")} `}
            {t("hint")}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors",
          cookMode.isOn ? "bg-primary" : "bg-muted-foreground/40"
        )}
      >
        <span
          className={cn(
            "size-5 rounded-full bg-card shadow-sm transition-transform motion-reduce:transition-none",
            cookMode.isOn && "translate-x-4"
          )}
        />
      </span>
    </button>
  );
}
