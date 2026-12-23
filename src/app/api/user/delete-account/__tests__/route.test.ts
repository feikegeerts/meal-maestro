// @vitest-environment node
const state = vi.hoisted(() => ({ events: [] as string[], commitFails: false }));
const cleanUpRecipeImages = vi.hoisted(() => vi.fn());

const image = { imageUrl: "https://images.test/user-1/r-1/1.webp", userId: "user-1" };

vi.mock("@/db", () => ({
  db: {
    insert: () => ({ values: () => ({ returning: async () => [{ id: "audit-1" }] }) }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  },
}));
vi.mock("ws", () => ({ default: class {} }));
vi.mock("@neondatabase/serverless", () => ({
  neonConfig: {},
  Pool: class {
    end = async () => undefined;
  },
}));
vi.mock("drizzle-orm/neon-serverless", () => ({
  drizzle: () => ({
    transaction: async (run: (tx: unknown) => Promise<unknown>) => {
      const result = await run({
        delete: () => ({ where: () => ({ returning: async () => [image] }) }),
      });
      if (state.commitFails) throw new Error("rolled back");
      state.events.push("commit");
      return result;
    },
  }),
}));
vi.mock("@/lib/auth-server", () => ({
  requireAuth: vi.fn().mockResolvedValue({ user: { id: "user-1", email: "a@test.com" } }),
}));
vi.mock("@/lib/image-service", () => ({ cleanUpRecipeImages }));

import { NextRequest } from "next/server";
import { POST } from "../route";

const deleteAccount = () =>
  POST(
    new NextRequest("http://localhost/api/user/delete-account", {
      method: "POST",
      body: JSON.stringify({ confirmationPhrase: "a@test.com" }),
    }),
  );

describe("POST /api/user/delete-account", () => {
  beforeEach(() => {
    state.events = [];
    state.commitFails = false;
    cleanUpRecipeImages.mockReset().mockImplementation(async () => {
      state.events.push("images");
    });
  });

  it("removes the recipe images after the deletion is committed", async () => {
    const response = await deleteAccount();

    expect(response.status).toBe(200);
    expect((await response.json()).deletedData.recipes).toBe(1);
    expect(cleanUpRecipeImages).toHaveBeenCalledExactlyOnceWith([image]);
    expect(state.events).toEqual(["commit", "images"]);
  });

  it("keeps the images when the deletion is rolled back", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.commitFails = true;

    expect((await deleteAccount()).status).toBe(500);
    expect(cleanUpRecipeImages).not.toHaveBeenCalled();
  });
});
