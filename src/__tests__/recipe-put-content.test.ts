// @vitest-environment node
import { NextRequest } from "next/server";
import { PUT } from "@/app/api/recipes/[id]/route";

const mocks = vi.hoisted(() => {
  const chain = { set: vi.fn().mockReturnThis(), where: vi.fn().mockReturnThis(), returning: vi.fn() };
  return { chain, update: vi.fn(() => chain) };
});
vi.mock("@/db", () => ({ db: { update: mocks.update } }));
vi.mock("@/lib/auth-server", () => ({ requireAuth: vi.fn(async () => ({ user: { id: "user" } })) }));
vi.mock("@/lib/partnership-service", () => ({ recipeAccessCondition: vi.fn() }));
vi.mock("@/lib/image-service", () => ({ ImageService: class {} }));

const pita = { id: "i1", name: "Pita", amount: 4, unit: null };
const section = { id: "s1", title: "Falafel", instructions: "Bake", ingredients: [pita] };
const put = (body: object) => PUT(
  new NextRequest("https://meal-maestro.example/api/recipes/r1", { method: "PUT", body: JSON.stringify(body) }),
  { params: Promise.resolve({ id: "r1" }) },
);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.chain.returning.mockResolvedValue([{ id: "r1" }]);
});

describe("app recipe PUT: ingredients and sections", () => {
  it("normalizes supplied fields and writes nothing else", async () => {
    expect((await put({ ingredients: [{ ...pita, amount: 0, unit: "el" }] })).status).toBe(200);
    expect((await put({ sections: [{ ...section, title: " Falafel " }] })).status).toBe(200);
    expect((await put({ title: "Pita" })).status).toBe(200);
    expect(mocks.chain.set.mock.calls).toEqual([
      [{ ingredients: [{ ...pita, amount: null, unit: "tbsp" }] }],
      [{ sections: [section] }],
      [{ title: "Pita" }],
    ]);
  });

  it("reports ingredient errors before section errors", async () => {
    const badSections = [{ ...section, title: "", ingredients: [] }];
    const both = await put({ ingredients: [{ ...pita, amount: -1 }], sections: badSections });
    expect(both.status).toBe(400);
    expect(await both.json()).toEqual({ error: "Ingredient amounts must be positive numbers or null" });

    const sections = await put({ sections: badSections, servings: 0 });
    expect(sections.status).toBe(400);
    expect(await sections.json()).toEqual({
      error: "Section 1 title is required; Section 1 must include at least one ingredient",
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
