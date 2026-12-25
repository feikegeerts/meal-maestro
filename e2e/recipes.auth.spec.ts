import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  missingEnvironment,
  missingEnvironmentMessage,
} from "./support/environment";

test.skip(missingEnvironment.length > 0, missingEnvironmentMessage);

test("create, edit, and delete a recipe through the UI", async ({ page }) => {
  test.setTimeout(90_000);
  const initialTitle = `E2E Appeltaart ${randomUUID().slice(0, 8)}`;
  const updatedTitle = `${initialTitle} bijgewerkt`;
  let recipeId: string | undefined;

  try {
    await page.goto("/nl/recipes/add");

    const createRequests: string[] = [];
    page.on("request", (request) => {
      if (
        new URL(request.url()).pathname === "/api/recipes" &&
        request.method() === "POST"
      ) {
        createRequests.push(request.url());
      }
    });
    await page
      .getByRole("button", { name: "Recept Aanmaken", exact: true })
      .click();
    const validationAlert = page.locator('[data-slot="alert"][role="alert"]');
    await expect(validationAlert).toContainText(
      "Geef je recept een titel",
    );
    await expect(validationAlert).toContainText(
      "Vul de instructies in",
    );
    await expect(validationAlert).toContainText(
      "Geef elk ingrediënt een naam",
    );
    expect(createRequests, "invalid form must not be submitted").toHaveLength(0);
    await expect(page.getByLabel("Titel", { exact: true })).toBeFocused();

    await page.getByLabel("Titel", { exact: true }).fill(initialTitle);
    await page
      .getByPlaceholder("Ingrediënt naam", { exact: true })
      .fill("appels");
    await page
      .locator("#description")
      .fill("Schil de appels, meng de ingrediënten en bak goudbruin.");

    const createResponsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/recipes" &&
        response.request().method() === "POST",
      { timeout: 60_000 },
    );
    await page
      .getByRole("button", { name: "Recept Aanmaken", exact: true })
      .click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status(), "create recipe API response").toBe(201);
    await expect(page).toHaveURL(/\/nl\/recipes\/[0-9a-f-]{36}$/i, {
      timeout: 30_000,
    });

    recipeId = page.url().match(/\/recipes\/([0-9a-f-]{36})$/i)?.[1];
    expect(recipeId, "the saved recipe URL should contain its id").toBeTruthy();
    await expect(
      page.getByRole("main").getByText(initialTitle, { exact: true }).last(),
    ).toBeVisible({ timeout: 30_000 });

    await page
      .getByRole("main")
      .getByRole("button", { name: "Bewerken", exact: true })
      .first()
      .click();
    const titleInput = page.getByLabel("Titel", { exact: true });
    await titleInput.fill(updatedTitle);

    // Every way out has to ask first; declining keeps the edit
    const waysOut = [
      () => page.getByRole("button", { name: "Annuleren", exact: true }).click(),
      () => page.locator('a[href="/nl/recipes"]:visible').first().click(),
    ];
    for (const leave of waysOut) {
      const dialogPromise = page.waitForEvent("dialog");
      const leaving = leave();
      const dialog = await dialogPromise;
      expect(dialog.message()).toContain("nog niet zijn opgeslagen");
      await dialog.dismiss();
      await leaving;
      await expect(titleInput).toHaveValue(updatedTitle);
    }

    await page
      .getByRole("button", { name: "Wijzigingen Opslaan", exact: true })
      .click();

    await expect(page).toHaveURL(/\/nl\/recipes\/[0-9a-f-]{36}$/i, {
      timeout: 30_000,
    });
    await expect(
      page.getByRole("main").getByText(updatedTitle, { exact: true }).last(),
    ).toBeVisible({ timeout: 30_000 });

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Meer acties", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Verwijderen", exact: true })
      .click();
    await expect(page).toHaveURL(/\/nl\/recipes\/?$/, { timeout: 30_000 });
    await expect(page.getByText(updatedTitle, { exact: true })).toHaveCount(0);
  } finally {
    // UI deletion is the assertion; this API cleanup protects the test account
    // from leftovers if an earlier assertion or navigation fails.
    if (recipeId) {
      await page
        .evaluate(async (id) => {
          await fetch(`/api/recipes/${id}`, {
            method: "DELETE",
            credentials: "include",
          });
        }, recipeId)
        .catch(() => {});
    }
  }
});

test("search and filter recipes", async ({ page }) => {
  test.setTimeout(75_000);
  const appeltaartTitle = "E2E Voorbeeld - Appeltaart";
  const tomatensoepTitle = "E2E Voorbeeld - Tomatensoep";
  const pannenkoekenTitle = "E2E Voorbeeld - Pannenkoeken";

  await page.goto("/nl/recipes");
  const appeltaart = page.getByText(appeltaartTitle, { exact: true });
  const tomatensoep = page.getByText(tomatensoepTitle, { exact: true });
  const pannenkoeken = page.getByText(pannenkoekenTitle, { exact: true });

  await expect(appeltaart).toBeVisible({ timeout: 30_000 });
  await expect(tomatensoep).toBeVisible({ timeout: 30_000 });
  await expect(pannenkoeken).toBeVisible({ timeout: 30_000 });

  const search = page.getByRole("searchbox", { name: "Recepten zoeken" });
  await search.fill(appeltaartTitle);
  await expect(appeltaart).toBeVisible();
  await expect(tomatensoep).toHaveCount(0);
  await expect(pannenkoeken).toHaveCount(0);

  await search.clear();
  await expect(tomatensoep).toBeVisible();
  await page.getByRole("button", { name: /^Nagerecht/ }).click();

  await expect(appeltaart).toBeVisible();
  await expect(tomatensoep).toHaveCount(0);
  await expect(pannenkoeken).toHaveCount(0);

  await page.getByRole("button", { name: "Wis filters", exact: true }).click();
  await expect(tomatensoep).toBeVisible();
  await expect(pannenkoeken).toBeVisible();
});

test("filter from the panel and switch views on a phone", async ({ page }) => {
  test.setTimeout(75_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nl/recipes");
  const appeltaart = page.getByRole("link", { name: /Voorbeeld - Appeltaart/ });
  const tomatensoep = page.getByRole("link", { name: /Voorbeeld - Tomatensoep/ });
  await expect(tomatensoep).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: /^Nagerecht/ }).click();
  await panel.getByRole("button", { name: /^Toon \d+ recept/ }).click();
  await expect(panel).toBeHidden();
  await expect(appeltaart).toBeVisible();
  await expect(tomatensoep).toHaveCount(0);

  await page.getByRole("button", { name: "Lijstweergave" }).click();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(appeltaart).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, "the list must fit the screen").toBeLessThanOrEqual(0);

  await appeltaart.click();
  await expect(page).toHaveURL(/\/nl\/recipes\/[0-9a-f-]{36}$/i, {
    timeout: 30_000,
  });
  await page.goBack();
  await expect(appeltaart).toBeVisible({ timeout: 30_000 });
  await expect(tomatensoep, "the filter survives a visit").toHaveCount(0);
});
