import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import replies from "./fixtures/ai-replies.json";
import {
  missingEnvironment,
  missingEnvironmentMessage,
} from "./support/environment";

test.skip(missingEnvironment.length > 0, missingEnvironmentMessage);
test.skip(
  Boolean(process.env.PLAYWRIGHT_BASE_URL),
  "Needs the local OpenAI stand-in",
);

test("AI chat fills in the recipe form and answers", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/nl/recipes/add");

  const input = page.getByPlaceholder("Typ of plak hier…", { exact: true });
  await input.fill("Maak een linzensoep");
  await input.press("Enter");

  await expect(page.getByText(replies.reply, { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByLabel("Titel", { exact: true })).toHaveValue(
    replies.recipe.title,
  );
  await expect(page.locator("#description")).toHaveValue(replies.recipe.description);
  await expect(
    page.getByPlaceholder("Ingrediënt naam", { exact: true }).first(),
  ).toHaveValue(replies.recipe.ingredients[0].name);
});

test("AI chat opens the filled-in form on a phone", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nl/recipes/add");

  const title = page.getByLabel("Titel", { exact: true });
  const input = page.getByPlaceholder("Typ of plak hier…", { exact: true });
  await expect(input).toBeVisible();
  await expect(title).toBeHidden();
  await input.fill("Maak een linzensoep");
  await page.keyboard.press("Enter");

  await expect(title).toBeVisible({ timeout: 30_000 });
  await expect(title).toHaveValue(replies.recipe.title);
  await expect(
    page.getByRole("button", { name: "Recept Aanmaken", exact: true }),
  ).toBeInViewport();
});

test("nutrition values are calculated and saved with the recipe", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const title = `E2E Voedingswaarden ${randomUUID().slice(0, 8)}`;
  // Through the page: Playwright's own requests leave out secure cookies on http
  await page.goto("/nl/recipes");
  const created = await page.evaluate(
    async (recipe) => {
      const response = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipe),
      });
      return { status: response.status, body: await response.json() };
    },
    {
      title,
      servings: 4,
      category: "main-course",
      season: "year-round",
      description: "Kook de linzen gaar.",
      ingredients: [
        { id: randomUUID(), name: "linzen", amount: 250, unit: "g", notes: "" },
      ],
    },
  );
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const recipeId: string = created.body.recipe.id;

  try {
    await page.goto(`/nl/recipes/${recipeId}`);
    await page
      .getByRole("button", { name: "Voedingswaarden ophalen", exact: true })
      .click();

    const calories = page
      .getByText(`${replies.nutrition.perPortion.calories} kcal`)
      .filter({ visible: true });
    await expect(calories.first()).toBeVisible({ timeout: 30_000 });

    await page.reload();
    await expect(calories.first()).toBeVisible({ timeout: 30_000 });
  } finally {
    const status = await page.evaluate(
      async (id) =>
        (await fetch(`/api/recipes/${id}`, { method: "DELETE" })).status,
      recipeId,
    );
    expect(status, "remove the test recipe").toBe(200);
  }
});
