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
        new URL(response.url()).pathname === `/api/shopping-list/${itemId}` &&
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
