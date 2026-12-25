// next.config.ts reads this file and cannot load the routing with next-intl
export const offlineLocales = ["nl", "en"] as const;

/** The only page that works without a connection. */
export const shoppingListPath = (locale: string) => `/${locale}/shopping-list`;

/**
 * Where the service worker stores that page. The query keeps the stored copy
 * apart from normal visits, which still get the newest version.
 */
export const offlinePagePath = (locale: string) =>
  `${shoppingListPath(locale)}?offline`;
