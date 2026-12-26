// @vitest-environment node
import { createHash } from "node:crypto";
import * as schema from "@/db/schema";
import { GET as guide } from "@/app/api/agent/v1/recipe-guide/route";
import { RecipeValidator } from "@/lib/recipe-validator";

const execute = vi.hoisted(() => vi.fn());
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(execute) };
});
vi.mock("@/lib/partnership-service", () => ({ recipeAccessCondition: vi.fn() }));

const userId = "11111111-1111-4111-8111-111111111111";
const token = "a".repeat(43);
const read = async (headers: Record<string, string> = { Authorization: `Bearer ${token}` }) => {
  const response = await guide(new Request("https://meal-maestro.example/api/agent/v1/recipe-guide", { headers }));
  return { status: response.status, body: await response.json() };
};
const forProfile = async (language: string | null, preference: string | null) => {
  execute.mockResolvedValue({ rows: [[language, preference]] });
  return (await read()).body;
};

beforeEach(() => {
  vi.stubEnv("MEAL_MAESTRO_AGENT_TOKEN_SHA256", createHash("sha256").update(token).digest("hex"));
  vi.stubEnv("MEAL_MAESTRO_AGENT_USER_ID", userId);
  execute.mockReset().mockResolvedValue({ rows: [["nl", "traditional-metric"]] });
});
afterEach(() => vi.unstubAllEnvs());

describe("agent recipe guide", () => {
  it("lists exactly the values the database accepts", async () => {
    const { status, body } = await read();
    expect(status).toBe(200);
    const { unit, ...values } = body.values;
    expect(values).toEqual({
      category: schema.recipeCategoryEnum.enumValues,
      season: schema.recipeSeasonEnum.enumValues,
      cuisine: schema.cuisineTypeEnum.enumValues,
      diet_types: schema.dietTypeEnum.enumValues,
      cooking_methods: schema.cookingMethodTypeEnum.enumValues,
      dish_types: schema.dishTypeEnum.enumValues,
      proteins: schema.proteinTypeEnum.enumValues,
      occasions: schema.occasionTypeEnum.enumValues,
      characteristics: schema.characteristicTypeEnum.enumValues,
    });
    // The app also offers cup, oz, lb and fl oz, but drops them when saving.
    expect(unit).toEqual(["g", "kg", "ml", "l", "tbsp", "tsp", "clove", "naar smaak", "to taste"]);
    for (const name of unit) {
      expect(RecipeValidator.normalizeIngredient({ id: "1", name: "x", amount: 1, unit: name }).unit).toBe(name);
    }
  });

  it("only reads the profile of the configured account", async () => {
    await read();
    expect(execute).toHaveBeenCalledTimes(1);
    const [sql, params] = execute.mock.calls[0];
    expect(sql).toBe(
      'select "language_preference", "unit_system_preference" from "user_profiles" where "user_profiles"."id" = $1 limit $2',
    );
    expect(params).toEqual([userId, 1]);
  });

  it("follows the language and unit preference of the account", async () => {
    const english = await forProfile("en", "precise-metric");
    expect(english.account).toEqual({
      language: "en", unit_preference: "precise-metric", preferred_units: ["g", "kg", "ml", "l", "clove"],
    });
    expect(english.guidance.language).toBe("Always respond in English.");
    expect(english.ingredient_fields.amount).toContain("Calculate actual converted amount");

    const american = await forProfile("nl", "us-traditional");
    expect(american.account.preferred_units).toEqual(["tbsp", "tsp", "clove"]);
    expect(american.guidance.language).toContain("Nederlands");

    const mixed = await forProfile("nl", "mixed");
    expect(mixed.guidance.units).toContain("don't convert");
    expect(mixed.account.preferred_units).toEqual(["g", "kg", "ml", "l", "tbsp", "tsp", "clove"]);
  });

  it("uses the chat's defaults without a preference or profile", async () => {
    const account = { language: "nl", unit_preference: "traditional-metric" };
    expect((await forProfile(null, null)).account).toMatchObject(account);
    execute.mockResolvedValue({ rows: [] });
    expect((await read()).body.account).toMatchObject(account);
  });

  it.each(["precise-metric", "traditional-metric", "us-traditional", "mixed"])(
    "has the quality rules without form or function instructions for %s",
    async (preference) => {
      const body = await forProfile("nl", preference);
      expect(body.guidance.quality).toContain("ACCURACY PRINCIPLE");
      expect(body.guidance.quality).toContain("INGREDIENT ORDERING");
      expect(body.guidance.scraped_recipe).toContain("Stay as close as possible");
      expect(body.fields.total_time).toContain("waiting");
      expect(JSON.stringify(body)).not.toMatch(/function|\bforms?\b|custom unit|update_recipe|undefined/i);
    },
  );

  it("requires the token", async () => {
    expect((await read({})).status).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });
});
