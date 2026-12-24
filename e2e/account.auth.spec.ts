import { expect, test } from "@playwright/test";
import {
  missingEnvironment,
  missingEnvironmentMessage,
} from "./support/environment";

test.skip(missingEnvironment.length > 0, missingEnvironmentMessage);

test("opening the settings page directly keeps a signed-in user there", async ({
  page,
}) => {
  // A slow session lookup gives a premature redirect time to happen.
  await page.route("**/api/auth/get-session*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.continue();
  });

  await page.goto("/nl/account");

  await expect(
    page.getByRole("main").getByText(process.env.TEST_USER_EMAIL!, { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/nl\/account\/?$/);
});
