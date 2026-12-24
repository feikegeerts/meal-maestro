import { test, expect } from "@playwright/test";

test("homepage loads", async ({ page }) => {
  await page.goto("/nl/");
  await expect(page).toHaveURL(/\/nl\/?/);
  await expect(page).toHaveTitle(/.+/);
});

test("homepage heading fades in", async ({ page }) => {
  await page.goto("/nl/");

  // toBeVisible ignores opacity and clipping, which is how the heading got lost before.
  const heading = page.getByRole("heading", { level: 1 });
  const reveal = heading.locator("..");
  await expect(reveal).toHaveCSS("opacity", "1");
  await expect(reveal).toHaveCSS("clip-path", /^inset\(0px\)$/);

  // The longest word must fit on a small phone, because the reveal clips it.
  await page.setViewportSize({ width: 360, height: 740 });
  const overflow = await heading.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("password pages are linked within the current language", async ({ page }) => {
  // A link without the locale redirects, and prefetching a redirect never settles.
  await page.goto("/nl/login");
  await expect(
    page.getByRole("link", { name: "Wachtwoord vergeten?" }),
  ).toHaveAttribute("href", "/nl/forgot-password");

  for (const path of ["/nl/forgot-password", "/nl/reset-password"]) {
    await page.goto(path);
    await expect(
      page.getByRole("main").locator('a[href$="/login"]').first(),
    ).toHaveAttribute("href", "/nl/login");
  }
});

test("recipes page sends signed-out visitors to login", async ({ page }) => {
  await page.goto("/nl/recipes");

  await expect(page).toHaveURL(/\/nl\/login(?:\?.*)?$/);
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
});
