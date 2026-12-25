/// <reference lib="webworker" />

import {
  CacheFirst,
  CacheableResponsePlugin,
  ExpirationPlugin,
  Serwist,
  StaleWhileRevalidate,
} from "serwist";
import type {
  PrecacheEntry,
  RouteHandlerCallbackOptions,
  SerwistGlobalConfig,
} from "serwist";
import { offlinePagePath, shoppingListPath } from "@/lib/offline-page";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/** How long a weak connection may take before the stored page is shown. */
const PAGE_TIMEOUT_MS = 4_000;

async function fetchPage({ event, request }: RouteHandlerCallbackOptions) {
  const preloaded: Response | undefined = await (event as FetchEvent)
    .preloadResponse;
  return preloaded ?? fetch(request);
}

/**
 * Loads pages from the network. Without a connection only the shopping list
 * works, so every other page leads there.
 */
async function handlePage(options: RouteHandlerCallbackOptions) {
  const { pathname, origin } = options.url;
  const locale = /^\/en(\/|$)/.test(pathname) ? "en" : "nl";
  const network = fetchPage(options);

  if (pathname.replace(/\/$/, "") !== shoppingListPath(locale)) {
    return network.catch(() =>
      Response.redirect(origin + shoppingListPath(locale)),
    );
  }

  const stored = async () =>
    (await serwist.matchPrecache(offlinePagePath(locale))) ?? network;
  const timeout = new Promise<void>((resolve) =>
    setTimeout(resolve, PAGE_TIMEOUT_MS),
  );
  return Promise.race([network.catch(stored), timeout.then(stored)]);
}

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin &&
        request.mode === "navigate" &&
        !url.pathname.startsWith("/api/"),
      handler: handlePage,
    },
    {
      matcher: ({ url }) => url.protocol === "https:" && url.hostname === "fonts.googleapis.com",
      handler: new CacheFirst({
        cacheName: "google-fonts-cache",
        plugins: [
          new ExpirationPlugin({
            maxEntries: 10,
            maxAgeSeconds: 60 * 60 * 24 * 365,
          }),
          new CacheableResponsePlugin({ statuses: [0, 200] }),
        ],
      }),
    },
    {
      matcher: ({ url }) => url.protocol === "https:" && url.hostname === "fonts.gstatic.com",
      handler: new CacheFirst({
        cacheName: "gstatic-fonts-cache",
        plugins: [
          new ExpirationPlugin({
            maxEntries: 10,
            maxAgeSeconds: 60 * 60 * 24 * 365,
          }),
          new CacheableResponsePlugin({ statuses: [0, 200] }),
        ],
      }),
    },
    {
      matcher: ({ url }) => /[.](?:jpg|jpeg|gif|png|svg|ico|webp)$/i.test(url.pathname),
      handler: new StaleWhileRevalidate({
        cacheName: "static-image-cache",
        plugins: [
          new ExpirationPlugin({
            maxEntries: 64,
            maxAgeSeconds: 24 * 60 * 60,
          }),
        ],
      }),
    },
    {
      matcher: ({ url }) => /[.](?:js|css)$/i.test(url.pathname),
      handler: new StaleWhileRevalidate({ cacheName: "static-resources" }),
    },
  ],
});

serwist.addEventListeners();
