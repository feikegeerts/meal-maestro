// @vitest-environment node
const state = vi.hoisted(() => ({ rows: [] as object[], limitCalls: [] as number[] }));

const cleanUpRecipeImages = vi.hoisted(() => vi.fn());
vi.mock("@/lib/image-service", () => ({ cleanUpRecipeImages }));

vi.mock("@/db", () => ({
  db: {
    delete: () => ({
      where: () => ({ returning: async () => state.rows }),
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          // Like a Drizzle query: awaitable as is, or narrowed with limit()
          orderBy: () =>
            Object.assign(Promise.resolve(state.rows), {
              limit: async (n: number) => {
                state.limitCalls.push(n);
                return state.rows.slice(0, n);
              },
            }),
        }),
      }),
    }),
  },
}));
vi.mock("@/lib/auth-server", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "user-1" } }),
}));
vi.mock("@/lib/partnership-service", () => ({
  recipeAccessCondition: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/recipe-response-mapper", () => ({ toRecipeResponse: (row: object) => row }));

import { NextRequest } from "next/server";
import { DELETE, GET } from "../route";

const list = async (search = "") => {
  const response = await GET(new NextRequest(`http://localhost/api/recipes${search}`));
  return (await response.json()) as { recipes: object[]; total: number };
};

describe("GET /api/recipes", () => {
  beforeEach(() => {
    state.rows = Array.from({ length: 75 }, (_, i) => ({ id: `r-${i}` }));
    state.limitCalls = [];
  });

  it("returns every recipe when no limit is given", async () => {
    const body = await list();
    expect(body.recipes).toHaveLength(75);
    expect(body.total).toBe(75);
  });

  it("honours an explicit limit", async () => {
    expect((await list("?limit=10")).recipes).toHaveLength(10);
    expect(state.limitCalls).toEqual([10]);
  });

  it.each(["abc", "0", "-5", "1.5"])("ignores the invalid limit %s", async (limit) => {
    expect((await list(`?limit=${limit}`)).recipes).toHaveLength(75);
  });
});

describe("DELETE /api/recipes", () => {
  it("cleans up the images of the deleted recipes", async () => {
    state.rows = [
      { id: "r-1", imageUrl: "https://images.test/user-1/r-1/1.webp", userId: "user-1" },
      { id: "r-2", imageUrl: null, userId: "partner" },
    ];

    const response = await DELETE(
      new NextRequest("http://localhost/api/recipes", {
        method: "DELETE",
        body: JSON.stringify({ ids: ["r-1", "r-2"] }),
      }),
    );

    expect(await response.json()).toEqual({
      success: true,
      deletedCount: 2,
      deletedIds: ["r-1", "r-2"],
    });
    expect(cleanUpRecipeImages).toHaveBeenCalledExactlyOnceWith(state.rows);
  });
});
