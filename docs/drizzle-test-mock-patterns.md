# Drizzle ORM Test Mock Patterns

After migrating from Supabase to Drizzle ORM + Neon, every test that transitively imports `@/db` needs a mock to prevent `neon(process.env.DATABASE_URL!)` from running at import time (DATABASE_URL isn't set in the test environment).

This document captures the patterns used across the test suite.

---

## Core Problem

`src/db/index.ts` calls `neon()` at module load time:

```ts
const sql = neon(process.env.DATABASE_URL!);
export const db = drizzle(sql, { schema });
```

Any test file that imports code which transitively imports `@/db` will crash unless `@/db` is mocked.

## Pattern 1: Simple Chainable Mock

For code that only does basic `db.select().from().where().limit()`:

```ts
vi.mock("@/db", () => ({
  db: {
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([{ languagePreference: "en" }]),
        }),
      }),
    }),
  },
}));
```

**Used in:** `email-template-service.test.ts`, `auth.integration.test.ts`

### Per-test overrides with `__` accessor pattern

Expose internal mock chains via a `__`-prefixed key for per-test configuration:

```ts
vi.mock("@/db", () => {
  const selectChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([{ languagePreference: "en" }]),
  };
  return {
    db: {
      select: vi.fn(() => selectChain),
      __selectChain: selectChain, // exposed for per-test overrides
    },
  };
});

// In test:
function getSelectChain() {
  const { db } = require("@/db");
  return db.__selectChain;
}

it("should handle Dutch locale", async () => {
  getSelectChain().limit.mockResolvedValue([{ languagePreference: "nl" }]);
  // ...
});
```

## Pattern 2: Module-Level Mutable State

For tests that need different DB responses per test, declare module-level `let` variables and reference them inside the `vi.mock()` factory. Because `vi.mock()` is hoisted but the factory closure captures references (not values), the mutable variables work correctly.

```ts
let rateLimitCount = 0;
let rateLimitInserts: Record<string, unknown>[] = [];

vi.mock("@/db", () => {
  const selectFn = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue([{ count: rateLimitCount }]),
    }),
  }));

  const insertFn = vi.fn().mockImplementation(() => ({
    values: vi.fn().mockImplementation((val: Record<string, unknown>) => {
      rateLimitInserts.push(val);
      return Promise.resolve({ rowCount: 1 });
    }),
  }));

  const deleteFn = vi.fn().mockImplementation(() => ({
    where: vi.fn().mockResolvedValue({ rowCount: 0 }),
  }));

  return { db: { select: selectFn, insert: insertFn, delete: deleteFn } };
});

// In beforeEach:
beforeEach(() => {
  rateLimitCount = 0;
  rateLimitInserts = [];
});
```

**Used in:** `scrape-recipe/route.test.ts`, `feedback.integration.test.ts`, `usage-limit-service.test.ts`

## Pattern 3: Multi-Query Dispatch

When code makes multiple different `db.select()` calls (e.g., profile lookup then custom units), dispatch based on call order or table argument:

```ts
vi.mock("@/db", () => {
  const profileChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
  };
  const customUnitsChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockResolvedValue([]),
  };

  let selectCallCount = 0;
  const selectFn = vi.fn().mockImplementation(() => {
    selectCallCount++;
    return {
      from: vi.fn().mockImplementation(() => {
        return selectCallCount <= 1 ? profileChain : customUnitsChain;
      }),
    };
  });

  return {
    db: {
      select: selectFn,
      __profileChain: profileChain,
      __customUnitsChain: customUnitsChain,
    },
  };
});
```

**Used in:** `recipe-chat-service.test.ts`

---

## Pattern 4: Stateful In-Memory Database

For integration tests where later calls depend on what earlier calls stored. Drizzle's real SQL runs on Node's built-in in-memory SQLite, so WHERE clauses and upserts are executed. It only contains the usage tables; see the file header for the differences from Postgres.

```ts
vi.mock("@/db", () => import("@/test-support/in-memory-usage-db"));
import { resetUsageDb } from "@/test-support/in-memory-usage-db";

beforeEach(() => resetUsageDb());
```

**Used in:** `usage-alert-emails.integration.test.ts`

---

## Mocking Neon Auth (`auth.getSession`)

For code using `requireAuth()` which delegates to `auth.getSession()`:

```ts
// Factory creates the vi.fn() internally (no hoisting issue)
vi.mock("@/lib/auth/server", () => ({
  auth: {
    getSession: vi.fn(),
  },
}));

import { auth } from "@/lib/auth/server";

// Grab reference to the mock AFTER import
const mockGetSession = vi.mocked(auth.getSession);

// In tests:
mockGetSession.mockResolvedValue({
  data: { user: { id: "user-1", email: "test@example.com", name: "Test", image: null } },
});
```

For tests that don't need to control the session directly, mock `requireAuth` instead:

```ts
vi.mock("@/lib/auth-server", () => ({
  requireAuth: vi.fn(),
}));

const mockRequireAuth = vi.mocked(requireAuth);

// Authenticated:
mockRequireAuth.mockResolvedValue({ user: { id: "user-1", email: "test@example.com" } });

// Unauthenticated:
mockRequireAuth.mockResolvedValue(
  new Response(JSON.stringify({ error: "Authentication required", code: "UNAUTHORIZED" }), { status: 401 })
);
```

---

## Vitest Mock Hoisting Gotcha

`vi.mock()` factories are hoisted to the top of the file, BEFORE any `const`/`let`/`import` statements. This means you **cannot** reference variables declared with `const` inside a `vi.mock()` factory:

```ts
// BROKEN — ReferenceError: Cannot access 'mockFn' before initialization
const mockFn = vi.fn();
vi.mock("@/some-module", () => ({ fn: mockFn }));
```

**Solutions:**

1. **`vi.hoisted()`** (preferred when you need shared mock references):
   ```ts
   const mocks = vi.hoisted(() => ({
     fn: vi.fn(),
   }));
   vi.mock("@/some-module", () => ({ fn: mocks.fn }));
   // In tests: mocks.fn.mockResolvedValue(...)
   ```

2. **Factory-internal mock + post-import reference**:
   ```ts
   vi.mock("@/some-module", () => ({ fn: vi.fn() }));
   import { fn } from "@/some-module";
   const mockFn = vi.mocked(fn);
   ```

3. **`__`-prefixed accessor pattern** (when you need the mock before import resolves):
   ```ts
   vi.mock("@/some-module", () => {
     const mock = vi.fn();
     return { fn: mock, __mockFn: mock };
   });
   function getMock() {
     return require("@/some-module").__mockFn;
   }
   ```

4. **Module-level `let` variables** (for mutable state the factory reads at call time):
   ```ts
   let returnValue = "default";
   vi.mock("@/some-module", () => ({
     fn: vi.fn().mockImplementation(() => returnValue),
   }));
   // Works because `let` is hoisted (as undefined) and the factory
   // reads it at call time, not at definition time.
   ```

---

## ESM Modules

Some dependencies (such as the Neon Auth chain) are ESM-only. The repo runs tests with **Vitest** (`vitest.config.ts` for unit tests and `vitest.integration.config.ts` for integration tests), which transforms ESM natively via Vite — no `transformIgnorePatterns` entry is needed. Always use `vi.mock`/`vi.fn`/`vi.hoisted` rather than Jest APIs.

---

## Quick Reference: Which Pattern to Use

| Scenario | Pattern |
|---|---|
| Code does a single `db.select()` chain | Pattern 1 (simple) |
| Need different DB responses per test | Pattern 2 (mutable state) |
| Code does multiple different queries | Pattern 3 (multi-query dispatch) |
| Later calls depend on stored state | Pattern 4 (in-memory database) |
| Testing `requireAuth()` itself | Mock `@/lib/auth/server` |
| Testing a route that calls `requireAuth()` | Mock `@/lib/auth-server` |
