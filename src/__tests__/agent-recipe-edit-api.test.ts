// @vitest-environment node
import { createHash } from "node:crypto";
import { inArray, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { recipes } from "@/db/schema";
import { GET as get, PATCH as patch } from "@/app/api/agent/v1/recipes/[id]/route";
import { recipeAccessCondition } from "@/lib/partnership-service";

const mocks = vi.hoisted(() => {
  const update = { set: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), returning: vi.fn() };
  const select = { from: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), limit: vi.fn() };
  return { update, select, db: { update: vi.fn(() => update), select: vi.fn(() => select) } };
});
vi.mock("@/db", () => ({ db: mocks.db }));
vi.mock("@/lib/partnership-service", () => ({ recipeAccessCondition: vi.fn() }));

const userId = "11111111-1111-4111-8111-111111111111";
const partnerId = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const token = "a".repeat(43);
const version = "2026-01-01T10:00:00.123Z";
const nutrition = { perPortion: { calories: 500 }, meta: { source: "ai", cacheKey: "old" } };
const pita = { id: "i1", name: "Pita", amount: 4, unit: null };
const section = { id: "s1", title: "Falafel", instructions: "Bake", ingredients: [pita] };
const row = {
  id, userId, title: "Falafel pita", ingredients: [pita], sections: [],
  description: "Bake the falafel", servings: 4, category: "main-course",
  nutrition, lastEaten: null, createdAt: new Date(version), updatedAt: new Date(version),
};

const send = (body: unknown, { recipeId = id, headers = {} as Record<string, string> } = {}) => patch(
  new Request(`https://meal-maestro.example/api/agent/v1/recipes/${recipeId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }),
  { params: Promise.resolve({ id: recipeId }) },
);
const edit = (changes: object) => send({ expected_updated_at: version, ...changes });
const toQuery = (value: SQL) => new PgDialect().sqlToQuery(value);
const updateCondition = () => toQuery(mocks.update.where.mock.calls[0][0]);
const written = () => mocks.update.set.mock.calls[0][0];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MEAL_MAESTRO_AGENT_TOKEN_SHA256", createHash("sha256").update(token).digest("hex"));
  vi.stubEnv("MEAL_MAESTRO_AGENT_USER_ID", userId);
  vi.stubEnv("MEAL_MAESTRO_AGENT_TIMEZONE", "Europe/Amsterdam");
  vi.mocked(recipeAccessCondition).mockImplementation(async (account) => inArray(recipes.userId, [account, partnerId]));
  mocks.update.returning.mockResolvedValue([row]);
  mocks.select.limit.mockResolvedValue([row]);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("agent recipe edit", () => {
  it.each([
    ["ingredients", [pita]],
    ["description", "Bake for 20 minutes"],
    ["sections", [section]],
  ])("replaces only %s and leaves every omitted field alone", async (field, value) => {
    expect((await edit({ [field]: value })).status).toBe(200);
    // Nutrition is not written either, like in the app.
    expect(Object.keys(written()).sort()).toEqual([field, "updatedAt"].sort());
    expect(written()[field]).toEqual(value);
  });

  it("can replace all fields at once and remove sections", async () => {
    expect((await edit({ ingredients: [pita], description: "Bake", sections: [] })).status).toBe(200);
    expect(written()).toMatchObject({ ingredients: [pita], description: "Bake", sections: [] });
  });

  it("returns the full recipe in the same shape as GET", async () => {
    const response = await edit({ description: "Bake" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    const result = await response.json();
    const read = await (await get(
      new Request("https://meal-maestro.example", { headers: { Authorization: `Bearer ${token}` } }),
      { params: Promise.resolve({ id }) },
    )).json();
    expect(result).toEqual({ success: true, recipe: read.recipe });
    expect(result.recipe).toMatchObject({ id, nutrition, updated_at: version, last_eaten: null });
  });

  it("normalizes ingredients like the app", async () => {
    await edit({
      ingredients: [{ ...pita, amount: 0, unit: "stuks" }],
      sections: [{ ...section, title: " Falafel ", ingredients: [{ ...pita, unit: "el" }] }],
    });
    expect(written().ingredients).toEqual([{ ...pita, amount: null, unit: null }]);
    expect(written().sections).toEqual([{ ...section, ingredients: [{ ...pita, unit: "tbsp" }] }]);
  });

  it("scopes the UPDATE to the ID, accessible owners and expected version", async () => {
    await edit({ description: "Bake" });
    expect(recipeAccessCondition).toHaveBeenCalledWith(userId);
    const { sql, params } = updateCondition();
    // Millisecond precision: a stored .123456 has to match the .123 from GET.
    expect(sql).toBe(
      '(("recipes"."id" = $1 and "recipes"."user_id" in ($2, $3)) and ' +
      `date_trunc('milliseconds', "recipes"."updated_at") = $4::timestamp)`,
    );
    expect(params).toEqual([id, userId, partnerId, version]);
  });

  it("reads microseconds from Postgres as the truncated milliseconds it compares with", () => {
    expect((recipes.updatedAt.mapFromDriverValue("2026-01-01 10:00:00.123999") as Date).toISOString())
      .toBe(version);
  });

  it("matches a missing version explicitly", async () => {
    mocks.select.limit.mockResolvedValue([{ ...row, updatedAt: null }]);
    const read = await get(
      new Request("https://meal-maestro.example", { headers: { Authorization: `Bearer ${token}` } }),
      { params: Promise.resolve({ id }) },
    );
    expect((await read.json()).recipe.updated_at).toBeNull();

    expect((await send({ expected_updated_at: null, description: "Bake" })).status).toBe(200);
    expect(updateCondition().sql).toContain('"recipes"."updated_at" is null');
    expect(updateCondition().params).toEqual([id, userId, partnerId]);
  });

  it("always stores a later version than the one it replaces", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(version));
    await edit({ description: "Bake" });
    const { sql, params } = toQuery(written().updatedAt);
    expect(sql).toBe(
      `greatest($1::timestamp, date_trunc('milliseconds', "recipes"."updated_at") + interval '1 millisecond')`,
    );
    expect(params).toEqual([version]);
  });

  it("edits a partner's recipe", async () => {
    mocks.update.returning.mockResolvedValue([{ ...row, userId: partnerId }]);
    const response = await edit({ description: "Bake" });
    expect(response.status).toBe(200);
    expect((await response.json()).recipe.user_id).toBe(partnerId);
  });

  it("returns 409 when an accessible recipe has another version", async () => {
    mocks.update.returning.mockResolvedValue([]);
    const response = await edit({ description: "Bake" });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("changed since it was read");
    expect(mocks.db.update).toHaveBeenCalledTimes(1);
  });

  it("returns the same 404 for absent and inaccessible recipes", async () => {
    mocks.update.returning.mockResolvedValue([]);
    mocks.select.limit.mockResolvedValue([]);
    const response = await edit({ description: "Bake" });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Recipe not found" });
    // The check behind 404/409 only looks at recipes this account can access.
    expect(toQuery(mocks.select.where.mock.calls[0][0]).params).toEqual([id, userId, partnerId]);
  });

  it.each([
    "title", "servings", "image_url", "user_id", "last_eaten", "nutrition", "updated_at", "id",
  ])("rejects the unsupported field %s", async (field) => {
    const response = await edit({ description: "Bake", [field]: "x" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain(field);
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it.each([
    ["no change", { expected_updated_at: version }],
    ["no version", { description: "Bake" }],
    ["a version without milliseconds", { expected_updated_at: "2026-01-01T10:00:00Z", description: "Bake" }],
    ["a version that is no date", { expected_updated_at: "yesterday", description: "Bake" }],
    ["null as field", { expected_updated_at: version, description: null }],
    ["an array", []],
    ["null", null],
    ["malformed JSON", "{"],
    ["an empty body", ""],
  ])("rejects %s", async (_name, body) => {
    expect((await send(body)).status).toBe(400);
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it.each([
    ["no name", { ingredients: [{ id: "i1", amount: 1, unit: null }] }],
    ["an empty ID", { ingredients: [{ ...pita, id: "" }] }],
    ["a negative amount", { ingredients: [{ ...pita, amount: -1 }] }],
    ["an amount as text", { ingredients: [{ ...pita, amount: "4" }] }],
    ["a section without ingredients", { sections: [{ ...section, ingredients: [] }] }],
    ["a section without a title", { sections: [{ ...section, title: " " }] }],
    ["a negative amount in a section", { sections: [{ ...section, ingredients: [{ ...pita, amount: -1 }] }] }],
    ["an empty ingredient list", { ingredients: [] }],
    ["blank instructions", { description: " \n" }],
    ["a unit the app would drop", { ingredients: [{ ...pita, unit: "blik" }] }],
    ["such a unit in a section", { sections: [{ ...section, ingredients: [{ ...pita, unit: "cup" }] }] }],
  ])("rejects %s", async (_name, changes) => {
    const response = await edit(changes);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual(expect.any(String));
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it.each([
    ["ingredients", { ingredients: Array(201).fill(pita) }, 400],
    ["ingredients in sections", { sections: Array(3).fill({ ...section, ingredients: Array(67).fill(pita) }) }, 400],
    ["sections", { sections: Array(51).fill(section) }, 400],
    ["instructions", { description: "x".repeat(50_001) }, 400],
    ["bytes", { description: "é".repeat(140_000) }, 413],
  ])("rejects too many %s", async (_name, changes, status) => {
    expect((await edit(changes)).status).toBe(status);
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it("rejects an invalid UUID and a missing token before querying", async () => {
    const body = { expected_updated_at: version, description: "Bake" };
    expect((await send(body, { recipeId: "bad" })).status).toBe(400);
    expect((await send(body, { headers: { Authorization: "" } })).status).toBe(401);
    expect(recipeAccessCondition).not.toHaveBeenCalled();
    expect(mocks.db.update).not.toHaveBeenCalled();
  });

  it("does not expose or log recipe contents when the database fails", async () => {
    mocks.update.returning.mockRejectedValue(new Error("Failed query: Secret sauce"));
    const response = await edit({ description: "Secret sauce" });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Internal server error" });
    expect(vi.mocked(console.error).mock.calls).toEqual([["Agent API request failed"]]);
  });
});
