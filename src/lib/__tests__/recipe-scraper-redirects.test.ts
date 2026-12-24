import { http, HttpResponse } from "msw";
import { server } from "@/__mocks__/server";
import { resetCircuitBreaker } from "@/lib/scraper/circuit-breaker";
import { RecipeScraper } from "../recipe-scraper";

const start = "https://redirect-test.com";
const recipePage = `<script type="application/ld+json">
  {"@type":"Recipe","name":"Soep","recipeYield":["4","4 personen"],"recipeInstructions":["Kook."]}
</script>`;

function redirect(from: string, to: string, status = 301) {
  return http.get(from, () => new HttpResponse(null, { status, headers: { location: to } }));
}

describe("RecipeScraper redirects", () => {
  beforeEach(() => {
    resetCircuitBreaker("redirect-test.com");
  });

  it("follows absolute and relative redirects to the recipe", async () => {
    server.use(
      redirect(`${start}/oud`, "https://www.redirect-test.com/oud"),
      redirect("https://www.redirect-test.com/oud", "/nieuw", 308),
      http.get("https://www.redirect-test.com/nieuw", () => HttpResponse.html(recipePage))
    );

    const result = await RecipeScraper.scrapeRecipe(`${start}/oud`);

    expect(result).toMatchObject({
      success: true,
      data: { title: "Soep", servings: 4, description: "Kook." },
    });
  });

  it.each(["http://127.0.0.1/geheim", "http://[::1]/geheim", "http://169.254.169.254/latest"])(
    "never requests %s",
    async (internalUrl) => {
      const requested = vi.fn();
      server.use(
        redirect(`${start}/val`, internalUrl, 302),
        http.get(internalUrl, () => {
          requested();
          return HttpResponse.html(recipePage);
        })
      );

      const result = await RecipeScraper.scrapeRecipe(`${start}/val`);

      expect(result.success).toBe(false);
      expect(requested).not.toHaveBeenCalled();
    }
  );

  it("stops when a site keeps redirecting", async () => {
    const requested = vi.fn();
    server.use(
      http.get(`${start}/rondje`, () => {
        requested();
        return new HttpResponse(null, { status: 302, headers: { location: "/rondje" } });
      })
    );

    const result = await RecipeScraper.scrapeRecipe(`${start}/rondje`);

    expect(result.success).toBe(false);
    expect(requested).toHaveBeenCalledTimes(6);
  });
});
