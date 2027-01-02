import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';
import withSerwistInit from "@serwist/next";
import { offlineLocales, offlinePagePath } from "./src/lib/offline-page";

const withNextIntl = createNextIntlPlugin('./src/app/i18n/request.ts');

const nextConfig: NextConfig = {
  // Hosts besides localhost that may open the dev server, such as a phone
  allowedDevOrigins: process.env.ALLOWED_DEV_ORIGINS?.split(",")
    .map((host) => host.trim())
    .filter(Boolean),
  images: {
    // A changed recipe photo gets a new URL, so resized versions never go stale
    minimumCacheTTL: 60 * 60 * 24 * 31,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/a/**',
      },
{
        protocol: 'https',
        hostname: 'images.meal-maestro.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.r2.dev',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  cacheOnNavigation: true,
  // A reload would interrupt sending the changes that were made offline
  reloadOnOnline: false,
  // The app only works offline once every stored file has been downloaded, so
  // leave out the homepage videos (7 MB) and the empty scripts of API routes
  globPublicPatterns: ["*", "!(video)/**"],
  exclude: [/^static\/chunks\/app\/api\//],
  // Store the shopping list page together with the scripts of the same build
  manifestTransforms: [
    async (manifest) => ({
      manifest: [
        ...manifest,
        ...offlineLocales.map((locale) => ({
          url: offlinePagePath(locale),
          revision: randomUUID(),
          size: 0,
        })),
      ],
    }),
  ],
  disable: process.env.NODE_ENV === "development",
});

export default withSerwist(withNextIntl(nextConfig));
