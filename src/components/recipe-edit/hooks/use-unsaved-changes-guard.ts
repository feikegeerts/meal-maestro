import { useCallback, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

/** The part of the Navigation API used here; not in TypeScript's DOM types yet. */
type NavigateEvent = Event & { navigationType: string };

/**
 * Asks for confirmation before unsaved form changes are lost.
 *
 * Covers closing or reloading the tab, links anywhere on the page and, in
 * browsers with the Navigation API, the back button. Code that navigates with
 * the router has to call `confirmDiscard()` first.
 */
export function useUnsavedChangesGuard() {
  const t = useTranslations("recipeForm");
  const isDirtyRef = useRef(false);

  const setDirty = useCallback((isDirty: boolean) => {
    isDirtyRef.current = isDirty;
  }, []);

  const confirmDiscard = useCallback((): boolean => {
    if (!isDirtyRef.current) return true;
    if (!window.confirm(t("unsavedChangesConfirm"))) return false;
    // Prevents a second prompt from the navigation that follows
    isDirtyRef.current = false;
    return true;
  }, [t]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirtyRef.current) event.preventDefault();
    };

    // Capture phase, so this runs before the click handler of next/link
    const handleClick = (event: MouseEvent) => {
      const opensElsewhere =
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey;
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (opensElsewhere || !link || link.target === "_blank") return;

      const staysOnPage =
        link.origin === window.location.origin &&
        link.pathname === window.location.pathname;
      if (!staysOnPage && !confirmDiscard()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const handleNavigate = (event: Event) => {
      const isBackOrForward =
        (event as NavigateEvent).navigationType === "traverse";
      if (isBackOrForward && event.cancelable && !confirmDiscard()) {
        event.preventDefault();
      }
    };

    const { navigation } = window as Window & { navigation?: EventTarget };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleClick, true);
    navigation?.addEventListener("navigate", handleNavigate);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleClick, true);
      navigation?.removeEventListener("navigate", handleNavigate);
    };
  }, [confirmDiscard]);

  return { setDirty, confirmDiscard };
}
