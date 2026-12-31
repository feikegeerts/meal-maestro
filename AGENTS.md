# AGENTS.md

A dedicated guide for AI coding agents (Codex, Cursor, Aider, Copilot, Claude, etc.) working in this repository. This complements `README.md` (human-focused overview), `docs/fork-setup.md` (human fork/account setup guide), and `ToDo.md` (roadmap / backlog).

> **Working on someone's fork or a new environment?** Read `docs/fork-setup.md` and `.env.example` first. Never ask for or reuse the original maintainer's credentials, production database, or Vercel project. Human account setup (Neon, Google OAuth, OpenAI, Cloudflare R2, Resend, Vercel) is a manual step for the user — guide them through it rather than inventing env values. Confirm whether the user is working locally or on a deployment before changing auth, CI, or deploy configuration.

---

**Next.js Initialization**: If the `next-devtools-mcp` server is available in your environment, call its `init` tool first. This establishes proper context and ensures Next.js queries use official documentation. If that MCP server is not configured (common in forks), skip it and read the relevant guide in `node_modules/next/dist/docs/` directly.

## High-Priority Context Files

Load these first for almost any task:

- `README.md` – human overview & tech stack
- `docs/fork-setup.md` – fork/account setup and environment variables
- `.env.example` – environment variable template
- `ToDo.md` – roadmap & pending work
- `package.json` – scripts, dependencies, version
- `tsconfig.json` – TypeScript compiler settings
- `next.config.ts` – Next.js configuration & PWA setup

Supplementary frequently relevant files:

- `src/app/layout.tsx` – root layout & global providers
- `src/proxy.ts` – Next.js 16 request proxy (renamed from middleware; i18n routing)
- `src/lib/` – domain/business logic utilities
- `src/contexts/` – React context providers
- `src/db/schema.ts` – Drizzle ORM schema (source of truth for DB structure)
- `drizzle/` – database migrations
- `src/config/usage-limits.ts` – server-side AI spend thresholds & alert tuning

When modifying or adding tests, also inspect:

- `vitest.config.ts` & `vitest.integration.config.ts` (tests run with Vitest, not Jest)
- `src/__tests__/` & `src/__mocks__/`

---

## Project Overview (Agent-Focused)

Meal Maestro is an AI‑augmented recipe management platform built on Next.js (App Router) + Neon (Postgres) + Drizzle ORM + OpenAI. It enables users to store, search, and interact with recipes using conversational AI.

Primary domains:

1. Recipes (CRUD, scaling, unit conversion, tagging, seasonal metadata)
2. User Auth & Profiles (Neon Auth / Better Auth, Google OAuth)
3. AI Interaction (OpenAI model usage + cost tracking)
4. Media (Recipe images with compression & upload via Cloudflare R2)
5. Settings & Theming (Dark mode, custom units, preferences)

Database & ORM:
- Database: Neon (Postgres) — schema in `src/db/schema.ts` (Drizzle ORM)
- Migrations: `drizzle/` (managed via `drizzle-kit`)
- Storage: Cloudflare R2 via S3-compatible API (`@aws-sdk/client-s3`)
- **CRITICAL: The Neon HTTP driver (`neon-http`) does NOT support `db.transaction()`.** Use `db.batch([...])` when multiple related writes must succeed or fail together (it runs as one non-interactive transaction), or individual queries otherwise. Do not wrap Drizzle calls in `db.transaction()` — it will throw at runtime, and a mocked `db` in tests hides that.

---

## Environment & Setup Commands

- Runtime: Node.js **24.x** (`.nvmrc` is `24`; `package.json` `engines.node` is pinned to `24.x` so Vercel stays on Node 24 instead of auto-upgrading to a newer major). Keep CI workflows on Node 24 and GitHub Actions on Node-24-compatible major versions.
- Install dependencies: `pnpm install`
- Start dev server: `pnpm dev` (Next.js @ localhost:3000)
- Type check: `pnpm type-check` (`tsc --noEmit`)
- Lint: `pnpm lint`
- Run unit tests: `pnpm test`
- Run all checks: `pnpm verify` (type-check + lint + unit + integration tests)
- Build production: `pnpm build`
- Start production: `pnpm start`

Environment variables live in `.env.local`; the committed template is `.env.example`, and human setup instructions are in `docs/fork-setup.md`. Never commit `.env.local` or print secrets. For agent-created features requiring new env vars: add them to `.env.example` with a comment, update `docs/fork-setup.md`, and note that Vercel deployments set values in the Vercel dashboard (do not put secrets in `vercel.json`).

### Fork / New Environment Onboarding

- A fork uses its own Neon project (database + Neon Auth), OpenAI key, Cloudflare R2 bucket, Resend key (or local placeholders), and Vercel project. Never ask for or reuse the maintainer's production credentials or database.
- Required env groups: `DATABASE_URL` (required at import), `NEON_AUTH_BASE_URL` + `NEON_AUTH_COOKIE_SECRET` (required for auth), `NEXT_PUBLIC_APP_URL`. Resend values (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_REPLY_TO`) are validated when email-touching routes (including AI usage-limit routes) load — use valid-looking local placeholders if the user is not sending email yet. OpenAI is needed for AI chat/nutrition. R2 values are needed for images and recipe deletion (`ImageService` constructor throws if absent).
- Google sign-in is configured in the Neon Console: OAuth Client ID/secret from Google Cloud Console, with redirect URI `{NEON_AUTH_BASE_URL}/callback/google`. Email/password sign-in also exists. Localhost is pre-approved by Neon Auth; deployed origins must be added as trusted domains in Neon Auth or login fails with `Invalid origin`.
- If a service/account is missing, tell the user which account and setting to create/fill in (point to `docs/fork-setup.md`) instead of fabricating credentials or bypassing validation.
- `next.config.ts` contains maintainer-specific values (`allowedDevOrigins` NAS hostname; `images.remotePatterns` for `images.meal-maestro.com` and `**.r2.dev`). Update only when relevant to the fork; do not assume `meal-maestro.com` is the fork's domain.
- Never run migrations against the upstream production database from a computer; the release applies them after the owner approves (see "Production migrations" in `README.md`). Do not run destructive DB scripts unless the user explicitly asks and has confirmed the target is their own database.

### Test Tooling Note

The test suite runs with **Vitest** (`vitest.config.ts`, `vitest.integration.config.ts`). Use `vi.mock`, `vi.fn`, and `vi.hoisted` in new/updated tests — not Jest APIs. There are no Jest configs or Jest dependencies in the repo.

---

## Key Architectural Conventions

- Prefer server components by default; opt into client components with `"use client"` only when interactivity is required.
- Central domain utilities reside in `src/lib/` (e.g. recipe utilities, auth helpers, formatting). Avoid duplicating logic in components.
- React contexts in `src/contexts/` should remain light wrappers over pure utility functions in `src/lib/`.
- The shopping list works offline. Read and change it only through `src/lib/shopping-list-store.ts`, which stores the list and unsent changes on the device; do not add React Query mutations for it. The service worker (`src/app/sw.ts`) stores the page itself together with the scripts of the same build.
- Use absolute imports with `@/` path alias (configured in tsconfig).
- Keep `types/` purely for type/interface/enum declarations (no business logic). Logic belongs in `lib/`.

### Drizzle ORM camelCase vs API snake_case

**Critical**: The Drizzle schema (`src/db/schema.ts`) uses camelCase column names (`displayName`, `avatarUrl`, `languagePreference`, `unitSystemPreference`, `createdAt`, `updatedAt`), but the frontend types and all API responses use snake_case (`display_name`, `avatar_url`, `language_preference`, etc.).

**Any API route returning Drizzle query results must map camelCase → snake_case** before sending the response. See `src/app/api/user/profile/route.ts` `toSnakeCase()` for the pattern. The frontend `UserProfile` type is defined in `src/lib/profile-types.ts` (snake_case).

---

## Code Style Guidelines

- TypeScript strict mode; no implicit anys.
- Prefer functional & composable utilities over large classes.
- Consistent React patterns: small focused components, collocate component-specific helpers.
- Tailwind CSS v4 for styling + shadcn/ui primitives.
- Keep JSX clean: avoid deeply nested conditional logic inline—extract helpers.
- Use descriptive function names (e.g. `formatFractionalQuantity`, `scaleRecipeIngredients`).
- Avoid premature premature optimization—only optimize data fetching/rendering after profiling.

Formatting:

- Enforced by Prettier + ESLint (run `pnpm lint --fix` to apply).
- Use consistent naming: kebab-case files, camelCase functions, PascalCase components.

---

## Testing Instructions

- All unit tests: `pnpm test`
- Focus a single test file: `pnpm test -- <pattern>`
- Add tests for new utility functions in `src/__tests__/` (mirroring folder structure where helpful).
- Mock external network interactions with MSW (`src/__mocks__/handlers.ts`).
- Add edge case coverage for: empty ingredient lists, scaling >10x, invalid unit conversions, missing auth session.
- Agents: If you modify logic in `recipe-utils` or auth flows, add or update tests accordingly before finishing.

### Drizzle ORM Test Mocking

Any test that transitively imports `@/db` **must** mock it to prevent `neon()` from running at import time. See `docs/drizzle-test-mock-patterns.md` for full patterns covering:

- Simple chainable mocks (`db.select().from().where()`)
- Module-level mutable state for per-test DB responses
- Multi-query dispatch (when code makes multiple different DB calls)
- Neon Auth (`auth.getSession`) mocking
- Vitest mock hoisting workarounds (`vi.hoisted`, `const` vs `let` in factories; use `vi.mock`/`vi.fn`)

Verification steps for most feature changes:

1. Lint passes (`pnpm lint`)
2. Tests green (`pnpm test`)
3. Type checks (no TS errors in editor or build)
4. App starts (`pnpm dev`) and affected UI path loads without runtime errors
5. For UI changes: if the `agent-browser` skill is available, use it for a quick smoke test; otherwise verify in a browser/dev server. For repeatable browser regression tests, use Playwright (`pnpm test:e2e`; see `docs/e2e-testing.md`). Authenticated E2E tests require a dedicated non-production Neon database/Auth environment configured through `.env.e2e.local`; never run recipe mutations against the credentials copied from `.env.local` unless they are explicitly isolated for testing.

---

## Recipe Domain Pointers

Primary utility source: `src/lib/recipe-utils.ts` (and related files). Types: `src/types/recipe.ts` (now mostly declarative). When adding new unit conversions or scaling logic:

- Keep logic pure & testable.
- Add tests for conversion precision (fractions, rounding).
- Update documentation comments if introducing new measurement systems.

When refactoring recipe code:

- Update imports referencing functions wrongly pulling from `types/`.
- Consolidate duplicate formatters.
- Consider splitting `recipe-utils` if it grows beyond ~600 lines (candidate modules: `unit-conversion.ts`, `parsing.ts`, `scaling.ts`).

---

## Auth Notes (Neon Auth)

- Authentication uses Neon Auth (Better Auth) — NOT Supabase Auth.
- Login page supports email/password sign-up/sign-in and Google OAuth. Google is optional; it is configured through the Neon Console (Providers → Google) using a Google Cloud OAuth client.
- Google OAuth redirect URI must be `{NEON_AUTH_BASE_URL}/callback/google` (Neon Auth's endpoint, not the app URL). For deployed apps, the deployment origin must be added as a trusted domain in Neon Auth (`Invalid origin` errors otherwise); localhost is pre-approved.
- Auth env vars: `NEON_AUTH_BASE_URL` (Auth URL from Neon Console) and `NEON_AUTH_COOKIE_SECRET` (32+ random chars). `src/lib/auth/server.ts` creates the server auth client at module load.
- Auth client: `src/lib/auth/client.ts` (browser), `src/lib/auth/server.ts` (server).
- Auth context: `src/lib/auth-context.tsx` provides `useAuth()` hook with `user`, `profile`, `signIn*`, `signOut`, `updateProfile`.
- Profile auto-provisioning: `GET /api/user/profile` creates a `user_profiles` row on first access if none exists. Admin role is assigned manually via `user_profiles.role` (default `user`).
- `AuthUser` type (`src/lib/auth-server.ts`): `{ id, email?, name?, image? }` — name/image come from Neon Auth session.
- Avoid exposing secrets in browser context.
- When modifying auth flows: ensure `src/proxy.ts` routing assumptions and the `/api/auth/[...path]` handler remain intact.

---

## AI / OpenAI Usage Guidelines

- Models: default lightweight model (`gpt-4.1-nano` or `mini`) for routine tasks; escalate to larger only if necessary.
- Track cost usage service in `src/lib/` (see usage/cost related utilities) — update if adding new model endpoints.
- Provide verification prompts for AI-generated recipe transformations (e.g., re-check ingredient counts).

---

## Performance & Loading

- Use `use-intelligent-loading.ts` for progressive UX patterns.
- Defer large, rarely-used components via dynamic import if impacting FCP.
- Compress images client-side (see `use-image-compression.ts` and `client-image-compression.ts`).

---

## Security Considerations

- Never log secrets in server logs.
- Validate any user-provided external URLs before fetching.
- Ensure uploaded images are validated/maybe transcoded.
- Keep dependency updates minimal & tested—add a short note if bumping major versions.

---

## Common Tasks (for Agents)

Add a new recipe field:

1. Update type in `src/types/recipe.ts`.
2. Adjust parsing/validation in `recipe-utils`.
3. Migrate DB if persisted (create migration via `drizzle-kit generate` in `drizzle/`).
4. Update form component(s) & tests.

Add unit conversion:

1. Extend conversion map.
2. Add tests (edge cases: fractional values, rounding).
3. Document in comment block near conversion map.

---

## Pull Request / Commit Guidance

This project uses **Conventional Commits** for a readable history. Release notes are written by hand in the release pull request (see below). Version bumps are selected explicitly during release preparation. Every commit message must follow the format:

```
<type>: <description>
```

| Type | Use for |
|---|---|
| `feat: ...` | Features |
| `fix: ...` | Bug Fixes |
| `feat!: ...` or `BREAKING CHANGE:` in footer | Breaking changes |
| `chore:`, `docs:`, `test:`, `refactor:`, `ci:`, `style:` | Other changes |

**Rules:**
- Keep commits scoped to one logical change.
- Before finishing: run lint + test.
- If migration added: mention `DB MIGRATION` in commit body and in the release pull request, below the `---` line.
- Reference ToDo item IDs if closing roadmap tasks.
- Select release versions explicitly with `pnpm version patch|minor|major --no-git-tag-version`.
- Do not create or push release tags from `preview`; the release workflow tags the merged `main` commit.
- **Fork note:** personal forks do not need the upstream release/version-bump ceremony; deploy/release workflows are guarded to the upstream repository. Use Vercel's Git integration or configure the fork's own secrets if the user wants automated deploys. Do not spend time bumping release versions unless the user asks.

### How releases work

1. Develop and validate changes on `preview`. Feature branches target `preview`, never `main`: CI does not run for other pull requests to `main`, and `main` requires it.
2. Before the production PR, run `pnpm version <patch|minor|major> --no-git-tag-version` on `preview`, commit the package version, and push it.
3. Open the `preview` → `main` pull request with the release notes as its description (see "Writing release notes") and ask the owner to review it. If the release contains a migration, say so and explain what the SQL does.
4. The owner approves the pull request (`.github/CODEOWNERS`; new commits dismiss the approval). Merge it with a **merge commit** after CI passes (type check, lint, unit, integration and E2E tests; see `docs/e2e-testing.md`). CI runs once, on the push to `preview`, and the pull request reuses that result. Never rebase or squash: that gives the commits new IDs on `main` and makes the branches diverge.
5. If `drizzle/` changed since the last successful release, the `main` run waits for the owner's approval in the `production-db` environment, applies the migrations and only then deploys. Migrations must work with the version that is still live.
6. After the `CI/CD` workflow succeeds for the `main` push, the `Release` workflow reads `package.json`, creates `v<version>` on the exact `main` commit, and publishes a GitHub Release with the notes from the pull request. Without a description it falls back to generated notes.
7. If that release already exists, the workflow exits successfully without creating a duplicate.

There is no generated release PR. Agents prepare the release; the owner approves the `preview` → `main` pull request and, when there are migrations, the database step. Do not work around either approval. New release notes are maintained by GitHub Releases rather than by an automated commit to `CHANGELOG.md`.

Relevant workflow: `.github/workflows/release.yml`.

### Writing release notes

The release workflow publishes the pull request description up to the first line that contains only `---`. Put anything for reviewers (test results, checks before merging, known gaps) below that line.

- Write in English, like everything else on GitHub: commits, pull requests and releases.
- Write for people who use the app: say what they notice, not which function or library changed. "Nutrition values work again", not "set reasoning_effort to none".
- Start with one bold line that sums up the release. Then use only the sections that apply: `### New`, `### Improved`, `### Fixed`, `### Good to know` (changed behaviour or limits) and `### Under the hood` (one or two lines at most).
- One short sentence per item. Check every claim against the commits since the previous tag, and leave out changes that fix something introduced in the same release.
- Never describe a vulnerability that is still open.

---

## Prompting Tips (Codex / Agents)

Include in your task prompt when relevant:

- Exact file paths you intend to modify.
- Specific failing test names or stack traces.
- Desired acceptance criteria enumerated clearly.
- Verification commands (see Testing Instructions section).

Encourage the agent to:

- Break large refactors into staged commits.
- Add tests before major logic changes.
- List affected files before applying bulk edits.

---

## Change Management & Sync

If you materially alter conventions (folder layout, build commands, testing strategy), update this `AGENTS.md` in the same PR.

Automation suggestions (optional future additions):

- Script to diff `CLAUDE.md` vs `AGENTS.md` for divergence.
- Pre-commit hook verifying `AGENTS.md` references only existing file paths.

---

## Migration Note

`CLAUDE.md` previously held a slim context list. Its content is now fully represented and expanded here. `CLAUDE.md` can be deprecated or left temporarily for human continuity. Prefer agents to load `AGENTS.md` first.

---

## Quick Reference Cheat Sheet

| Action               | Command              |
| -------------------- | -------------------- |
| Install deps         | `pnpm install`       |
| Dev server           | `pnpm dev`           |
| Run tests            | `pnpm test`          |
| Lint                 | `pnpm lint`          |
| Build prod           | `pnpm build`         |
| Start prod           | `pnpm start`         |
| Generate migration   | `pnpm db:generate`   |
| Apply migrations     | `pnpm db:migrate`    |
| Open Drizzle Studio  | `pnpm db:studio`     |

---

## Maintenance Owner

Primary maintainer: (update with GitHub handle if desired). If unclear, inspect recent commit authors.

---

## Closing Guidance

Agents: When completing tasks, summarize changes, list verification steps performed, and surface any risky assumptions or follow-up suggestions explicitly.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
