const requiredEnvironment = [
  "TEST_USER_EMAIL",
  "TEST_USER_PASSWORD",
  "E2E_DATABASE_URL",
  "E2E_NEON_AUTH_BASE_URL",
  "E2E_NEON_AUTH_COOKIE_SECRET",
] as const;

export const missingEnvironment = requiredEnvironment.filter(
  (key) => !process.env[key],
);

export const missingEnvironmentMessage = `Authenticated E2E requires: ${missingEnvironment.join(", ")}`;
