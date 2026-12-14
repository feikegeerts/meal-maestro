# GitHub Copilot Instructions

Read `AGENTS.md` first — it is the primary guide for AI agents working in this repository. Also read `docs/fork-setup.md` and `.env.example` before helping with fork setup, environment variables, accounts, or deployment.

Key repository rules:

- Stack: Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 + Drizzle ORM over Neon (Postgres) + Neon Auth (Better Auth) + OpenAI + Cloudflare R2. Runtime: Node.js 24.x (pinned in `package.json` engines and `.nvmrc`).
- Package manager: pnpm. Use `pnpm verify` (type-check + lint + unit + integration tests) or at least `pnpm lint` and relevant tests before finishing.
- Tests run with **Vitest**, not Jest (`vi.mock`, `vi.fn`, `vi.hoisted`). Test files live in `src/__tests__/` and `src/lib/__tests__/`.
- Next.js middleware lives in `src/proxy.ts` (renamed from middleware in Next.js 16).
- API routes returning Drizzle rows must map camelCase columns to snake_case before responding (see `toSnakeCase()` in `src/app/api/user/profile/route.ts`).
- The Neon HTTP driver does not support `db.transaction()` — use individual queries.
- Never commit `.env.local`, log secrets, or ask the user for the original maintainer's credentials. Each fork uses its own Neon, Google OAuth, OpenAI, Cloudflare R2, Resend, and Vercel accounts.
- When a required service/account is missing, explain which account and setting the user needs to create; do not invent production credentials or bypass env validation.
- Consult `node_modules/next/dist/docs/` before using Next.js APIs that may have changed.
