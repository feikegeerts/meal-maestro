// @vitest-environment node
import { NextRequest } from "next/server";
import { POST } from "@/app/api/recipes/route";

const mocks = vi.hoisted(() => {
  const chain = { values: vi.fn().mockReturnThis(), returning: vi.fn() };
  return { chain, insert: vi.fn(() => chain) };
});
vi.mock("@/db", () => ({ db: { insert: mocks.insert } }));
vi.mock("@/lib/auth-server", () => ({ requireAuth: vi.fn(async () => ({ user: { id: "user" } })) }));
vi.mock("@/lib/partnership-service", () => ({ recipeAccessCondition: vi.fn() }));
vi.mock("@/lib/image-service", () => ({ cleanUpRecipeImages: vi.fn() }));

const pita = { id: "i1", name: "Pita", amount: 4, unit: null };
const section = { id: "s1", title: "Falafel", instructions: "Bake", ingredients: [pita] };
const minimal = {
  title: "Falafel pita", servings: 4, category: "main-course", ingredients: [pita], description: "Bake",
};
const post = (body: object) => POST(
  new NextRequest("https://meal-maestro.example/api/recipes", { method: "POST", body: JSON.stringify(body) }),
);
const stored = {
  title: "Falafel pita", servings: 4, category: "main-course", ingredients: [pita], sections: [],
  description: "Bake", reference: null, prepTime: null, cookTime: null, totalTime: null,
  pairingWine: null, notes: null, utensils: [], cuisine: undefined, season: undefined,
  dietTypes: [], cookingMethods: [], dishTypes: [], proteins: [], occasions: [], characteristics: [],
  nutrition: null, userId: "user",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.chain.returning.mockResolvedValue([{ id: "r1", title: "Falafel pita", userId: "user" }]);
});

describe("app recipe POST", () => {
  it("stores a minimal recipe with defaults", async () => {
    const response = await post(minimal);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ success: true, recipe: { id: "r1", user_id: "user" } });
    expect(mocks.chain.values.mock.calls).toEqual([[stored]]);
  });

  it("normalizes every field and ignores unknown ones", async () => {
    const tags = {
      diet_types: ["vegan"], cooking_methods: ["oven"], dish_types: ["wrap"], proteins: ["meat-substitute"],
      occasions: ["picnic"], characteristics: ["easy"],
    };
    await post({
      ...minimal, ...tags, servings: "6", cuisine: "middle-eastern", season: "summer",
      ingredients: [{ ...pita, amount: 0, unit: "el" }, { ...pita, unit: "blik" }],
      reference: " https://example.com ", pairing_wine: " Rosé ", notes: " Lekker ",
      utensils: [" Oven ", "Oven", ""], prep_time: "10", cook_time: 20, user_id: "someone-else", id: "r9",
    });
    expect(mocks.chain.values.mock.calls).toEqual([[{
      ...stored, servings: 6, cuisine: "middle-eastern", season: "summer",
      ingredients: [{ ...pita, amount: null, unit: "tbsp" }, { ...pita, unit: null }],
      reference: "https://example.com", pairingWine: "Rosé", notes: "Lekker",
      utensils: ["Oven"], prepTime: 10, cookTime: 20, totalTime: 30,
      dietTypes: ["vegan"], cookingMethods: ["oven"], dishTypes: ["wrap"], proteins: ["meat-substitute"],
      occasions: ["picnic"], characteristics: ["easy"],
    }]]);
  });

  it("keeps an explicit empty total time and blank optional texts as null", async () => {
    await post({ ...minimal, prep_time: 10, total_time: null, reference: " ", pairing_wine: "", notes: " " });
    expect(mocks.chain.values.mock.calls).toEqual([[{ ...stored, prepTime: 10 }]]);
  });

  it("derives the description from sections and leaves the ingredient list empty", async () => {
    await post({
      title: "Falafel pita", servings: 4, category: "main-course", description: " ",
      sections: [{ ...section, title: " Falafel " }, { ...section, id: "s2", title: "Saus", instructions: "Roer" }],
    });
    expect(mocks.chain.values.mock.calls).toEqual([[{
      ...stored, ingredients: [], description: "Falafel: Bake\n\nSaus: Roer",
      sections: [section, { ...section, id: "s2", title: "Saus", instructions: "Roer" }],
    }]]);
  });

  it.each([
    [
      "missing ingredients before missing description and bad times",
      { ingredients: [], description: "", prep_time: -1 },
      "At least one ingredient is required unless sections are provided",
    ],
    [
      "a missing description before bad ingredients",
      { description: " ", ingredients: [{ ...pita, amount: -1 }] },
      "Description is required unless sections are provided",
    ],
    [
      "bad ingredients before bad sections",
      { ingredients: [{ ...pita, amount: -1 }], sections: [{ ...section, title: "" }] },
      "Ingredient amounts must be positive numbers or null",
    ],
    [
      "bad sections before bad times",
      { sections: [{ ...section, title: "", ingredients: [] }], prep_time: -1 },
      "Section 1 title is required; Section 1 must include at least one ingredient",
    ],
    [
      "all other problems together",
      {
        reference: "x".repeat(1025), pairing_wine: "x".repeat(256), notes: "x".repeat(4001),
        utensils: "oven", prep_time: 1.5, cook_time: "lang", total_time: -1,
      },
      "Reference must be 1024 characters or fewer; Wine pairing must be 255 characters or fewer; " +
      "Notes must be 4000 characters or fewer; Utensils must be an array of strings when provided; " +
      "Prep time must be a whole number of minutes; Cook time must be a number of minutes when provided; " +
      "Total time cannot be negative",
    ],
  ])("reports %s", async (_name, changes, error) => {
    const response = await post({ ...minimal, ...changes });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
