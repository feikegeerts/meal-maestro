import { RecipeScraper } from "@/lib/recipe-scraper";
import type { ScrapeResult } from "@/lib/scraper/types";
import { UrlDetector } from "@/lib/url-detector";
import { checkUserRateLimit } from "@/lib/user-rate-limit";

const SCRAPE_RATE_LIMIT = { maxRequests: 10, windowMs: 60 * 1000 };

/** One limit per user: the app and the agent API count together. */
export function checkScrapeRateLimit(userId: string) {
  return checkUserRateLimit(userId, "/api/scrape-recipe", SCRAPE_RATE_LIMIT);
}

/** Returns the URL without tracking parameters, or null when it is not HTTP(S). */
export function normalizeScrapeUrl(url: string): string | null {
  const trimmedUrl = url.trim();
  return UrlDetector.isValidUrl(trimmedUrl) ? UrlDetector.normalizeUrl(trimmedUrl) : null;
}

/** Scrapes a normalized URL. RecipeScraper itself blocks internal addresses. */
export async function scrapeRecipeUrl(url: string) {
  const result = await RecipeScraper.scrapeRecipe(url);
  if (!result.success) {
    return {
      success: false as const,
      error: result.error || "Failed to extract recipe data from the provided URL",
    };
  }
  return {
    success: true as const,
    data: {
      ...result.data,
      source: result.source as Exclude<ScrapeResult["source"], "blocked" | "failed">,
      url,
      domainDescription: UrlDetector.getDomainDescription(url),
    },
  };
}
