"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/** Empties the list after a confirmation. Shows only its icon on a phone. */
export function ClearAllButton({ onClearAll }: { onClearAll: () => void }) {
  const t = useTranslations("shoppingList");
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          className="size-11 sm:h-9 sm:w-auto"
          aria-label={t("clearAll")}
        >
          <Trash2 />
          <span className="hidden sm:inline">{t("clearAll")}</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("clearAllTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("clearAllDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onClearAll}>
            {t("clearAll")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
