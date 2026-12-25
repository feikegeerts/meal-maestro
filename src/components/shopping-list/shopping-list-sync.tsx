"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { useShoppingListSync } from "@/lib/hooks/use-shopping-list";
import { shoppingListStore } from "@/lib/shopping-list-store";

/** Keeps the shopping list in sync on every page. Renders nothing. */
export function ShoppingListSync() {
  const { knownUserId } = useAuth();
  const t = useTranslations("shoppingList");
  useShoppingListSync(knownUserId);

  useEffect(
    () => shoppingListStore.onRejected(() => toast.error(t("changeRejected"))),
    [t],
  );

  return null;
}
