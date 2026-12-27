import { agentJson, handleAgentRequest, parseAgentBody } from "@/lib/agent-api-auth";
import { ScrapeRecipeBodySchema } from "@/lib/request-schemas";
import {
  checkScrapeRateLimit,
  normalizeScrapeUrl,
  scrapeRecipeUrl,
} from "@/lib/scrape-recipe-service";

export const runtime = "nodejs";

/** Reads a recipe page and saves nothing. The URL and the result are not logged. */
export async function POST(request: Request) {
  return handleAgentRequest(request, async ({ userId }) => {
    const body = await parseAgentBody(request, ScrapeRecipeBodySchema.strict());
    if (body instanceof Response) return body;
    const url = normalizeScrapeUrl(body.url);
    if (!url) return agentJson({ error: "Invalid URL format" }, 400);

    const { allowed, retryAfter } = await checkScrapeRateLimit(userId);
    if (!allowed) {
      const response = agentJson({ error: `Rate limit exceeded. Try again in ${retryAfter} seconds.` }, 429);
      response.headers.set("Retry-After", String(retryAfter));
      return response;
    }

    const result = await scrapeRecipeUrl(url);
    return result.success ? agentJson(result) : agentJson({ error: result.error }, 422);
  });
}
