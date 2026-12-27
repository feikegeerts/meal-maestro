// @vitest-environment node
import { createHash } from "node:crypto";
import { getTableColumns, inArray } from "drizzle-orm";
import { recipes } from "@/db/schema";
import { POST as post } from "@/app/api/agent/v1/recipes/route";
import { recipeAccessCondition } from "@/lib/partnership-service";

// A real Drizzle instance: only the connection is fake, so the SQL is the SQL that would run.
const execute = vi.hoisted(() => vi.fn());
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(execute) };
});
vi.mock("@/lib/partnership-service", () => ({ recipeAccessCondition: vi.fn() }));

const userId = "11111111-1111-4111-8111-111111111111";
const partnerId = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const token = "a".repeat(43);
const uuid = expect.stringMatching(/^[0-9a-f-]{36}$/);

const pita = { id: "i1", name: "Pita", amount: 4, unit: null };
const minimal = { id, title: "Falafel pita", servings: 4, category: "main-course", ingredients: [pita], description: "Bake" };
const section = { title: "Falafel", instructions: "Bake", ingredients: [{ name: "Kikkererwten", amount: 400, unit: "g" }] };
const withSections = { id, title: "Falafel pita", servings: 4, category: "main-course", sections: [section] };

const columns = Object.keys(getTableColumns(recipes));
const storedRow = (changes: object = {}) => {
  const row: Record<string, unknown> = {
    id, userId, title: "Stored", ingredients: [pita], sections: [], servings: 4, description: "Bake",
    category: "main-course", utensils: [], createdAt: "2026-01-01 10:00:00.123456",
    updatedAt: "2026-01-01 10:00:00.123456", ...changes,
  };
  return columns.map((column) => row[column] ?? null);
};
const send = (body: unknown, headers: Record<string, string> = {}) => post(
  new Request("https://meal-maestro.example/api/agent/v1/recipes", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }),
);
/** The inserted values by column name, read back from the SQL and its parameters. */
const inserted = () => {
  const [sql, params] = execute.mock.calls[0] as [string, unknown[]];
  const [, names, values] = sql.match(/^insert into "recipes" \((.*?)\) values \((.*?)\) on conflict/)!;
  const list = values.split(", ");
  return Object.fromEntries(names.split(", ").map((name, index) => {
    const value = list[index];
    if (value === "default") return [name.slice(1, -1), undefined];
    const param = params[Number(value.slice(1)) - 1];
    return [name.slice(1, -1), typeof param === "string" && /^\[/.test(param) ? JSON.parse(param) : param];
  }));
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MEAL_MAESTRO_AGENT_TOKEN_SHA256", createHash("sha256").update(token).digest("hex"));
  vi.stubEnv("MEAL_MAESTRO_AGENT_USER_ID", userId);
  vi.mocked(recipeAccessCondition).mockImplementation(async (account) => inArray(recipes.userId, [account, partnerId]));
  execute.mockReset().mockResolvedValue({ rows: [storedRow()] });
});
afterEach(() => vi.unstubAllEnvs());

describe("agent recipe create", () => {
  it("stores a minimal recipe for the configured account", async () => {
    const response = await send(minimal);
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      success: true, created: true,
      recipe: { id, title: "Stored", user_id: userId, last_eaten: null, updated_at: "2026-01-01T10:00:00.123Z" },
    });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0][0]).toContain('on conflict ("id") do nothing returning "id", "user_id"');
    expect(inserted()).toMatchObject({
      id, user_id: userId, title: "Falafel pita", servings: 4, category: "main-course", ingredients: [pita],
      sections: [], description: "Bake", reference: null, prep_time: null, total_time: null, nutrition: null,
      image_url: undefined, last_eaten: undefined, created_at: undefined, updated_at: undefined,
    });
  });

  it("stores every supported field, normalized like the app", async () => {
    expect((await send({
      ...minimal, title: " Falafel pita ", cuisine: "middle-eastern", season: "summer", diet_types: ["vegan"],
      cooking_methods: ["oven", "baking"], dish_types: ["wrap"], proteins: ["meat-substitute"],
      occasions: ["picnic"], characteristics: ["easy"], reference: " https://example.com/falafel ",
      pairing_wine: "Rosé", notes: " Lekker ", utensils: ["Oven", "Oven"], prep_time: 10, cook_time: 20,
      ingredients: [{ name: "Olie", amount: 2, unit: "el", notes: "mild" }, { name: "Pita", amount: 4, unit: "stuks" }, { name: "Zout" }],
    })).status).toBe(201);
    expect(inserted()).toMatchObject({
      title: "Falafel pita", cuisine: "middle-eastern", season: "summer", diet_types: '{"vegan"}',
      cooking_methods: '{"oven","baking"}', dish_types: '{"wrap"}', proteins: '{"meat-substitute"}',
      occasions: '{"picnic"}', characteristics: '{"easy"}', reference: "https://example.com/falafel",
      pairing_wine: "Rosé", notes: "Lekker", utensils: '{"Oven"}', prep_time: 10, cook_time: 20, total_time: 30,
      ingredients: [
        { id: uuid, name: "Olie", amount: 2, unit: "tbsp", notes: "mild" },
        { id: uuid, name: "Pita", amount: 4, unit: null },
        { id: uuid, name: "Zout", amount: null, unit: null },
      ],
    });
    expect(new Set(inserted().ingredients.map((ingredient: { id: string }) => ingredient.id)).size).toBe(3);
  });

  it("fills the ingredients and description from sections, like the app", async () => {
    expect((await send(withSections)).status).toBe(201);
    const row = inserted();
    expect(row.sections).toEqual([{
      ...section, id: uuid, ingredients: [{ id: uuid, name: "Kikkererwten", amount: 400, unit: "g" }],
    }]);
    expect(row.ingredients).toEqual(row.sections[0].ingredients);
    expect(row.description).toBe("Falafel: Bake");
  });

  it.each([
    ["own", userId],
    ["partner's", partnerId],
  ])("returns the stored %s recipe unchanged when the ID exists", async (_name, owner) => {
    execute.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [storedRow({ userId: owner })] });
    const response = await send({ ...minimal, title: "Other title" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true, created: false, recipe: { id, title: "Stored", user_id: owner },
    });
    expect(execute).toHaveBeenCalledTimes(2);
    const [sql, params] = execute.mock.calls[1];
    expect(sql).toContain('where ("recipes"."id" = $1 and "recipes"."user_id" in ($2, $3))');
    expect(params.slice(0, 3)).toEqual([id, userId, partnerId]);
  });

  it("reveals nothing when the ID belongs to an inaccessible recipe", async () => {
    execute.mockResolvedValue({ rows: [] });
    const response = await send(minimal);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "This recipe ID cannot be used; nothing was saved. Generate a new one",
    });
  });

  it.each(["user_id", "userId", "owner", "nutrition", "image_url", "last_eaten", "created_at", "tags"])(
    "rejects the unsupported field %s",
    async (field) => {
      const response = await send({ ...minimal, [field]: partnerId });
      expect(response.status).toBe(400);
      expect((await response.json()).error).toContain(field);
      expect(execute).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["no ID", { id: undefined }, "id"],
    ["an ID that is no UUID", { id: "falafel" }, "id"],
    ["no title", { title: undefined }, "title"],
    ["a blank title", { title: " " }, "title"],
    ["a very long title", { title: "x".repeat(201) }, "title"],
    ["no servings", { servings: undefined }, "servings"],
    ["0 servings", { servings: 0 }, "servings"],
    ["101 servings", { servings: 101 }, "servings"],
    ["half servings", { servings: 2.5 }, "servings"],
    ["servings as text", { servings: "4 personen" }, "servings"],
    ["no category", { category: undefined }, "category"],
    ["an unknown category", { category: "diner" }, "category"],
    ["an unknown season", { season: "herfst" }, "season"],
    ["an unknown cuisine", { cuisine: "martian" }, "cuisine"],
    ["an unknown tag", { diet_types: ["paleo"] }, "diet_types"],
    ["no ingredients", { ingredients: undefined }, "At least one ingredient"],
    ["an empty ingredient list", { ingredients: [] }, "At least one ingredient"],
    ["no instructions", { description: undefined }, "Description is required"],
    ["blank instructions", { description: " \n" }, "instructions cannot be empty"],
    ["an ingredient without a name", { ingredients: [{ name: " " }] }, "name"],
    ["an unknown ingredient property", { ingredients: [{ name: "Pita", quantity: 4 }] }, "quantity"],
    ["a negative amount", { ingredients: [{ ...pita, amount: -1 }] }, "amounts must be positive"],
    ["a unit the app would drop", { ingredients: [{ ...pita, unit: "cup" }] }, "Unknown unit"],
    ["such a unit in a section", { sections: [{ ...section, ingredients: [{ name: "Pita", unit: "blik" }] }] }, "Unknown unit"],
    ["a section without a title", { sections: [{ ...section, title: " " }] }, "title is required"],
    ["a section without instructions", { sections: [{ ...section, instructions: "" }] }, "instructions are required"],
    ["a section without ingredients", { sections: [{ ...section, ingredients: [] }] }, "at least one ingredient"],
    ["an unknown section property", { sections: [{ ...section, description: "Bake" }] }, "description"],
    ["a negative time", { prep_time: -1 }, "prep_time"],
    ["a time as text", { total_time: "PT30M" }, "total_time"],
    ["a total time shorter than the preparation", { prep_time: 30, total_time: 20 }, "cannot be shorter"],
    ["utensils as text", { utensils: "oven" }, "utensils"],
    ["a long reference", { reference: "x".repeat(1025) }, "Reference must be"],
    ["a long wine pairing", { pairing_wine: "x".repeat(256) }, "Wine pairing must be"],
    ["long notes", { notes: "x".repeat(4001) }, "Notes must be"],
    ["too many ingredients", { ingredients: Array(201).fill(pita) }, "at most 200 ingredients"],
    ["too many section ingredients", { sections: Array(3).fill({ ...section, ingredients: Array(67).fill(pita) }) }, "at most 200 ingredients"],
    ["too many sections", { sections: Array(51).fill(section) }, "at most 50 sections"],
    ["long instructions", { description: "x".repeat(50_001) }, "50000 characters"],
  ])("rejects %s", async (_name, changes, reason) => {
    const response = await send({ ...minimal, ...changes });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain(reason);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([["malformed JSON", "{"], ["an empty body", ""], ["null", null], ["an array", []]])(
    "rejects %s",
    async (_name, body) => {
      expect((await send(body)).status).toBe(400);
      expect(execute).not.toHaveBeenCalled();
    },
  );

  it("rejects a body that is too large and a missing token", async () => {
    expect((await send({ ...minimal, notes: "é".repeat(140_000) })).status).toBe(413);
    expect((await send(minimal, { Authorization: "" })).status).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it("does not expose or log recipe contents when the database fails", async () => {
    execute.mockRejectedValue(new Error("Failed query: Secret sauce"));
    const response = await send({ ...minimal, title: "Secret sauce" });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Internal server error" });
    expect(vi.mocked(console.error).mock.calls).toEqual([["Agent API request failed"]]);
  });
});
