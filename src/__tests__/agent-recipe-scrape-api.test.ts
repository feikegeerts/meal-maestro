// @vitest-environment node
import { createHash } from "node:crypto";
import { http, HttpResponse } from "msw";
import { server } from "@/__mocks__/server";
import { POST as post } from "@/app/api/agent/v1/scrape-recipe/route";
import { resetCircuitBreaker } from "@/lib/scraper/circuit-breaker";
import { checkUserRateLimit } from "@/lib/user-rate-limit";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ default: { lookup }, lookup }));
vi.mock("@/lib/user-rate-limit", () => ({ checkUserRateLimit: vi.fn() }));

const userId = "11111111-1111-4111-8111-111111111111";
const token = "a".repeat(43);
const page = `<script type="application/ld+json">${JSON.stringify({
  "@type": "Recipe", name: "Geheime soep", recipeIngredient: ["1 ui"], recipeInstructions: ["Kook."],
  recipeYield: "4 personen", prepTime: "PT10M",
})}</script>`;
const send = (body: unknown, headers: Record<string, string> = {}) => post(
  new Request("https://meal-maestro.example/api/agent/v1/scrape-recipe", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...headers },
    body: JSON.stringify(body),
  }),
);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MEAL_MAESTRO_AGENT_TOKEN_SHA256", createHash("sha256").update(token).digest("hex"));
  vi.stubEnv("MEAL_MAESTRO_AGENT_USER_ID", userId);
  vi.mocked(checkUserRateLimit).mockResolvedValue({ allowed: true, retryAfter: 0, resetTime: 0 });
  lookup.mockReset().mockResolvedValue([{ address: "93.184.215.14", family: 4 }]);
  resetCircuitBreaker("soep.example");
});
afterEach(() => vi.unstubAllEnvs());

describe("agent recipe scrape", () => {
  it("returns the scraped data without logging it", async () => {
    server.use(http.get("https://soep.example/recept", () => HttpResponse.html(page)));
    const log = vi.spyOn(console, "log");
    const response = await send({ url: " https://soep.example/recept?utm_source=mail " });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      success: true,
      data: {
        title: "Geheime soep", ingredients: ["1 ui"], description: "Kook.", servings: 4, prepTime: "PT10M",
        source: "json-ld", url: "https://soep.example/recept", domainDescription: "soep.example",
      },
    });
    for (const method of [log, console.warn, console.error]) expect(method).not.toHaveBeenCalled();
  });

  it("shares the rate limit of the app", async () => {
    vi.mocked(checkUserRateLimit).mockResolvedValue({ allowed: false, retryAfter: 12, resetTime: 0 });
    const response = await send({ url: "https://soep.example/recept" });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("12");
    expect(checkUserRateLimit).toHaveBeenCalledWith(
      userId, "/api/scrape-recipe", { maxRequests: 10, windowMs: 60_000 },
    );
    expect(lookup).not.toHaveBeenCalled();
  });

  it.each(["http://127.0.0.1/geheim", "http://169.254.169.254/latest", "http://nas.local/"])(
    "never requests the internal address %s",
    async (url) => {
      const requested = vi.fn(() => HttpResponse.html(page));
      server.use(http.get(url, requested));
      const response = await send({ url });
      expect(response.status).toBe(422);
      expect((await response.json()).error).toContain("blocked for security reasons");
      expect(requested).not.toHaveBeenCalled();
    },
  );

  it("does not follow a redirect to an internal address", async () => {
    const requested = vi.fn(() => HttpResponse.html(page));
    server.use(
      http.get("https://soep.example/val", () =>
        new HttpResponse(null, { status: 302, headers: { location: "http://10.0.0.1/geheim" } })),
      http.get("http://10.0.0.1/geheim", requested),
    );
    expect((await send({ url: "https://soep.example/val" })).status).toBe(422);
    expect(requested).not.toHaveBeenCalled();
  });

  it.each([
    [{}], [{ url: 5 }], [{ url: "" }], [{ url: "geen url" }], [{ url: "ftp://example.com/x" }], [null],
    [{ url: "https://soep.example/recept", save: true }],
  ])("rejects %j before counting or fetching", async (body) => {
    const response = await send(body);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual(expect.any(String));
    expect(checkUserRateLimit).not.toHaveBeenCalled();
  });

  it("requires the token", async () => {
    expect((await send({ url: "https://soep.example/recept" }, { Authorization: "" })).status).toBe(401);
    expect(checkUserRateLimit).not.toHaveBeenCalled();
  });
});
