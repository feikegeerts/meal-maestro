import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  missingEnvironment,
  missingEnvironmentMessage,
} from "./support/environment";

test.skip(missingEnvironment.length > 0, missingEnvironmentMessage);

test("add, check, uncheck, and delete a shopping-list item", async ({ page }) => {
  test.setTimeout(90_000);
  const itemName = `E2E shopping item ${randomUUID().slice(0, 8)}`;
  let itemId: string | undefined;

  try {
    await page.goto("/nl/shopping-list");
    await expect(
      page.getByRole("heading", { name: "Boodschappenlijst", exact: true }),
    ).toBeVisible({ timeout: 30_000 });

    // With a slow refetch, a new item has to be usable before the list reloads
    await page.route("**/api/shopping-list", async (route) => {
      if (route.request().method() === "GET") {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
      }
      await route.continue();
    });

    await page
      .getByRole("textbox", { name: "New shopping list item" })
      .fill(itemName);
    const addResponsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/shopping-list" &&
        response.request().method() === "POST",
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: "Add item" }).click();
    const addResponse = await addResponsePromise;
    expect(addResponse.status(), "add shopping-list item").toBe(201);
    const addedItem = (await addResponse.json()) as { id: string };
    itemId = addedItem.id;
    await expect(page.getByText(itemName, { exact: true })).toBeVisible();

    const markDoneResponsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `/api/shopping-list/${itemId}` &&
        response.request().method() === "PATCH",
      { timeout: 30_000 },
    );
    await page.getByRole("checkbox", { name: `Mark ${itemName} as done` }).click();
    const markDoneResponse = await markDoneResponsePromise;
    expect(markDoneResponse.status(), "mark item done").toBe(200);
    await expect(
      page.getByRole("checkbox", { name: `Mark ${itemName} as unchecked` }),
    ).toBeVisible();

    const markUndoneResponsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `/api/shopping-list/${itemId}` &&
        response.request().method() === "PATCH",
      { timeout: 30_000 },
    );
    await page
      .getByRole("checkbox", { name: `Mark ${itemName} as unchecked` })
      .click();
    const markUndoneResponse = await markUndoneResponsePromise;
    expect(markUndoneResponse.status(), "mark item not done").toBe(200);
    await expect(
      page.getByRole("checkbox", { name: `Mark ${itemName} as done` }),
    ).toBeVisible();

    const deleteResponsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/shopping-list" &&
        response.request().method() === "DELETE",
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: `Delete ${itemName}` }).click();
    const deleteResponse = await deleteResponsePromise;
    expect(deleteResponse.status(), "delete shopping-list item").toBe(200);
    await expect(page.getByText(itemName, { exact: true })).toHaveCount(0);
    itemId = undefined;
  } finally {
    // Only remove the uniquely identified row created by this test.
    if (itemId) {
      await page
        .evaluate(async (id) => {
          await fetch(`/api/shopping-list/${id}`, {
            method: "DELETE",
            credentials: "include",
          });
        }, itemId)
        .catch(() => {});
    }
  }
});

test("fits a small phone and shows changes made elsewhere", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const item = (id: string, name: string, checked: boolean) => ({
    id, name, checked, user_id: "", amount: null, unit: null, notes: null,
    recipe_id: null, sort_order: 0, created_at: "", updated_at: "",
  });
  const items = [
    item("open", "Hottentottententententoonstellingsthee", false),
    item("done", "Melk", true),
  ];
  // A fixed list: no other rows can influence the layout or get changed
  await page.route("**/api/shopping-list", (route) => route.fulfill({ json: items }));

  await page.goto("/nl/shopping-list");
  await expect(page.getByText(items[0].name)).toBeVisible({ timeout: 30_000 });
  for (const name of ["Alles wissen", "Verwijder afgevinkt", "Add item"]) {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    expect(box, name).not.toBeNull();
    expect(box!.x, name).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, name).toBeLessThanOrEqual(320);
    expect(box!.height, name).toBeGreaterThanOrEqual(44);
  }
  const titleOverflow = await page
    .getByRole("heading", { name: "Boodschappenlijst", exact: true })
    .evaluate((title) => title.scrollWidth - title.clientWidth);
  expect(titleOverflow, "title runs under the button").toBeLessThanOrEqual(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  items.push(item("partner", "Eieren van je partner", false));
  await expect(page.getByText("Eieren van je partner")).toBeVisible({ timeout: 15_000 });
});

test("works offline and sends the changes later", async ({ page, context }) => {
  test.setTimeout(120_000);
  const run = randomUUID().slice(0, 8);
  const online = `E2E online ${run}`;
  const offline = `E2E offline ${run}`;
  const serverItems = () =>
    page.evaluate(async (id) => {
      const response = await fetch("/api/shopping-list");
      const items = (await response.json()) as Array<{
        id: string;
        name: string;
        checked: boolean;
      }>;
      return items.filter((item) => item.name.endsWith(id));
    }, run);
  const add = async (name: string) => {
    await page
      .getByRole("textbox", { name: "New shopping list item" })
      .fill(name);
    await page.getByRole("button", { name: "Add item" }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  };

  try {
    await page.goto("/nl/shopping-list");
    // The page is stored for offline use while the service worker installs
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, {
      timeout: 60_000,
    });
    await add(online);
    await expect.poll(async () => (await serverItems()).length).toBe(1);

    // Opening the app without a connection leads to the shopping list
    await context.setOffline(true);
    await page.goto("/nl/recipes");
    await expect(page).toHaveURL(/\/nl\/shopping-list$/);
    await expect(page.getByText(online, { exact: true })).toBeVisible();

    await add(offline);
    await page.getByRole("checkbox", { name: `Mark ${online} as done` }).click();
    await expect(page.getByText(/2 wijzigingen worden later/)).toBeVisible();

    // Closing and opening the app keeps the changes
    await page.reload();
    await expect(page.getByText(offline, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: `Mark ${online} as unchecked` }),
    ).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByText(/Geen verbinding/)).toHaveCount(0, {
      timeout: 20_000,
    });
    const saved = await serverItems();
    expect(saved.map(({ name, checked }) => [name, checked]).sort()).toEqual([
      [offline, false],
      [online, true],
    ]);
  } finally {
    await context.setOffline(false);
    await page
      .evaluate(async (id) => {
        const items = (await (await fetch("/api/shopping-list")).json()) as Array<{
          id: string;
          name: string;
        }>;
        const item_ids = items
          .filter((item) => item.name.endsWith(id))
          .map((item) => item.id);
        await fetch("/api/shopping-list", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_ids }),
        });
      }, run)
      .catch(() => {});
  }
});
