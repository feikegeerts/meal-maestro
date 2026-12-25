// @vitest-environment node
import { createHash } from "node:crypto";
import { GET, POST } from "@/app/api/agent/v1/shopping-list/route";
import { PATCH } from "@/app/api/agent/v1/shopping-list/[id]/route";
import * as service from "@/lib/shopping-list-service";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/partnership-service", () => ({ getPartnerUserIds: vi.fn() }));
vi.mock("@/lib/shopping-list-service", async (importOriginal) => ({
  ShoppingListError: (await importOriginal<typeof service>()).ShoppingListError,
  getShoppingList: vi.fn(),
  addFromRecipe: vi.fn(),
  setItemChecked: vi.fn(),
}));

const userId = "11111111-1111-4111-8111-111111111111";
const id = "33333333-3333-4333-8333-333333333333";
const token = "a".repeat(43);
const row = {
  id, user_id: userId, name: "melk", amount: 2, unit: "l", notes: null, recipe_id: null,
  checked: false, sort_order: 0, created_at: "", updated_at: "",
};
const item = { id, name: "melk", amount: 2, unit: "l", notes: null, checked: false };

const request = (method: string, body?: string, authorization = `Bearer ${token}`) =>
  new Request("https://meal-maestro.example/api/agent/v1/shopping-list", {
    method, body, headers: { Authorization: authorization },
  });
const add = (body: unknown) => POST(request("POST", JSON.stringify(body)));
const check = (body: unknown, itemId = id) =>
  PATCH(request("PATCH", JSON.stringify(body)), { params: Promise.resolve({ id: itemId }) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MEAL_MAESTRO_AGENT_TOKEN_SHA256", createHash("sha256").update(token).digest("hex"));
  vi.stubEnv("MEAL_MAESTRO_AGENT_USER_ID", userId);
  vi.mocked(service.getShoppingList).mockResolvedValue([row]);
  vi.mocked(service.addFromRecipe).mockResolvedValue({ added: 1, merged: 0, items: [row] });
  vi.mocked(service.setItemChecked).mockResolvedValue({ ...row, checked: true });
});
afterEach(() => vi.unstubAllEnvs());

it("requires the agent token on every route", async () => {
  const bad = `Bearer ${"b".repeat(43)}`;
  expect((await GET(request("GET", undefined, bad))).status).toBe(401);
  expect((await POST(request("POST", "{}", bad))).status).toBe(401);
  expect((await PATCH(request("PATCH", "{}", bad), { params: Promise.resolve({ id }) })).status).toBe(401);
  expect(service.getShoppingList).not.toHaveBeenCalled();
});

it("lists the items of the configured account without internal fields", async () => {
  const response = await GET(request("GET"));
  expect(await response.json()).toEqual({ items: [item] });
  expect(service.getShoppingList).toHaveBeenCalledWith(userId);
});

it("adds items without a recipe and reports what was already listed", async () => {
  const response = await add({ items: [{ name: " melk ", amount: 2, unit: "l" }, { name: "eieren" }] });
  expect(await response.json()).toEqual({
    success: true, added: 1, merged: 0, already_listed: 1, open_items: [item],
  });
  expect(service.addFromRecipe).toHaveBeenCalledWith(userId, null, [
    { name: "melk", amount: 2, unit: "l" }, { name: "eieren", amount: null, unit: null },
  ]);
});

it.each([
  null, {}, { items: [] }, { items: [{ name: " " }] }, { items: [{ name: "melk", amount: 0 }] },
  { items: [{ name: "melk", amount: 100000 }] }, { items: [{ name: "melk", user_id: id }] },
  { items: Array.from({ length: 51 }, () => ({ name: "melk" })) },
])("rejects invalid items: %j", async (body) => {
  expect((await add(body)).status).toBe(400);
  expect(service.addFromRecipe).not.toHaveBeenCalled();
});

it("rejects malformed JSON", async () => {
  expect((await POST(request("POST", "{"))).status).toBe(400);
});

it("checks an item off", async () => {
  expect(await (await check({ checked: true })).json()).toEqual({
    success: true, item: { ...item, checked: true },
  });
  expect(service.setItemChecked).toHaveBeenCalledWith(userId, id, true);
});

it("accepts only a valid ID and the checked field", async () => {
  expect((await check({ checked: true }, "bad")).status).toBe(400);
  expect((await check({ checked: "yes" })).status).toBe(400);
  expect((await check({ checked: true, name: "x" })).status).toBe(400);
  expect(service.setItemChecked).not.toHaveBeenCalled();
});

it.each(["NOT_FOUND", "FORBIDDEN"] as const)("returns the same 404 for %s", async (code) => {
  vi.mocked(service.setItemChecked).mockRejectedValue(new service.ShoppingListError(code, "x"));
  const response = await check({ checked: true });
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "Shopping list item not found" });
});
