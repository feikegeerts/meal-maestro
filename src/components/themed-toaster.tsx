"use client";

import { useTheme } from "next-themes";
import { Toaster, type ToasterProps } from "sonner";

/** Toasts in the theme chosen in the app, which can differ from the device setting. */
export function ThemedToaster(props: Omit<ToasterProps, "theme">) {
  const { theme = "system" } = useTheme();
  return <Toaster {...props} theme={theme as ToasterProps["theme"]} />;
}
