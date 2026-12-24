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

test("installed app gives iOS a solid colour for the status bar", async ({ page }) => {
  await page.goto("/nl/");
  const strip = page.locator(".status-bar-strip");
  await expect(strip).toBeHidden();

  // Browsers cannot emulate an installed app, so apply its media query everywhere.
  await page.evaluate(() => {
    const visit = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSMediaRule && rule.cssText.includes(".status-bar-strip")) {
          rule.media.mediaText = "all";
        } else if (rule instanceof CSSGroupingRule) {
          visit(rule.cssRules);
        }
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
  });

  // Without these exact conditions iOS blurs the top of the navigation again.
  await expect(strip).toHaveCSS("position", "fixed");
  await expect(strip).toHaveCSS("background-clip", "text");
  await expect(strip).toHaveCSS("pointer-events", "none");
  const { box, width, stripColour, navColour } = await strip.evaluate((el) => ({
    box: el.getBoundingClientRect().toJSON(),
    width: document.documentElement.clientWidth,
    stripColour: getComputedStyle(el).backgroundColor,
    navColour: getComputedStyle(document.querySelector("nav")!).backgroundColor,
  }));
  expect(box).toMatchObject({ top: 0, left: 0, width });
  expect(box.height).toBeGreaterThan(10);
  expect(stripColour).toBe(navColour);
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
