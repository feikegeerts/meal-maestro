# Fork Setup Guide (Windows)

A practical, step-by-step guide for setting up your **own copy (fork)** of Meal Maestro on **Windows 10/11**, written for non-professional developers using an AI assistant (GitHub Copilot, Claude, etc.). You do **not** need the original maintainer's accounts, secrets, or production database.

This guide assumes you use **PowerShell** (Windows Terminal or PowerShell). It does not require WSL, Docker, or a Linux environment. All account setup (Neon, Google Cloud, Cloudflare, OpenAI, Resend, Vercel) happens in your web browser.

For a minimal local copy you need a **Neon** account. Other services are optional depending on which features you want. For a public deployment you also need **Vercel**.

> **AI assistants:** Read `AGENTS.md` first. Use this guide to explain account/key steps to the human and ask them to complete steps that require logging into external websites. Never invent credentials or ask for the maintainer's production secrets.

---

## 1. Accounts and services checklist

| Service | Needed for | Local use? | Cost | Setup notes |
|---|---|---|---|---|
| **GitHub** | Forking the repository, saving your changes, optional Copilot | Required | Free (Copilot paid optional) | Fork the repo, clone your fork. |
| **Neon** | PostgreSQL database **and** Neon Auth (login) | **Required** | Free tier available | Create a project, copy `DATABASE_URL`, enable Neon Auth, copy Auth URL. |
| **Google Cloud** | "Sign in with Google" button | Optional | Free | Create an OAuth 2.0 Web client; register `{NEON_AUTH_BASE_URL}/callback/google` as the redirect URI. Email + password login works without it. |
| **OpenAI** | AI recipe chat and nutrition estimates | Optional (needed for AI features) | Paid per usage | Create an API key; add a small amount of credit. Recipe storage works without it. |
| **Cloudflare (R2)** | Recipe image uploads/storage | Optional (recommended) | Free tier available | Create an R2 bucket, public access URL, and an R2 API token. Without it, images fail and recipe deletion can error. |
| **Resend** | Admin usage-alert emails | Optional* | Free tier available | Create an API key and sender address. *The app expects valid-looking `RESEND_*` env values at startup; see section 5. |
| **Vercel** | Putting the app online | Optional (local only) | Free Hobby tier | Import the fork, set env vars, deploy. |
| **Custom domain / Cloudflare DNS / registrar** | Using your own domain name | Optional | Varies | Only if you want something other than `*.vercel.app`. |
| **GitHub Copilot / Claude** | AI coding assistant | Optional | Paid depending on plan | Either one can read the repo instructions for you. Copilot in VS Code is the simplest option on Windows. |

You do **not** need: Supabase (legacy, removed), Cloudflare DNS unless using a custom domain, Hermes/agent API keys, `next-devtools-mcp`, Tailscale, WSL, or any existing Vercel secrets from the original project.

---

## 2. Install local tools on Windows

Open **PowerShell** (Start menu → search "PowerShell" or "Windows Terminal"). Run the version checks after installing.

1. **Git for Windows**
   - Download from <https://git-scm.com/download/win> and run the installer with the default options.
   - This includes Git Credential Manager, which lets you sign in to GitHub through a browser window when you push/pull.

2. **Node.js 24**
   - Download the **Windows Installer (.msi)** for Node.js 24 from <https://nodejs.org> and run it.
   - Keep the default options, especially **Add to PATH**.
   - Verify in a **new** PowerShell window:
     ```powershell
     node --version   # should show v24.x
     npm --version
     ```

3. **pnpm 12**
   - In PowerShell:
     ```powershell
     npm install -g pnpm@12.30.1
     pnpm --version   # should show 12.x
     ```
   - If PowerShell says `pnpm` is not recognized, close and reopen PowerShell. If it still fails, see Troubleshooting.

4. **Editor + AI assistant**
   - Install **Visual Studio Code** from <https://code.visualstudio.com>.
   - Install the **GitHub Copilot** extension and sign in with your GitHub account, **or** use Claude Code if you already have it set up.

5. **Choose a project folder**
   - Avoid putting the project inside **OneDrive** (Desktop/Documents) — OneDrive syncing can lock files or cause `EPERM` errors during `pnpm install`.
   - A good location is `C:\Users\<your-name>\Projects\meal-maestro`. Create the folder in PowerShell:
     ```powershell
     New-Item -ItemType Directory -Force "$HOME\Projects"
     ```

Verify the tools in PowerShell:

```powershell
git --version
node --version   # v24.x
pnpm --version   # 12.x
```

---

## 3. Fork and clone the repository

1. On GitHub, open `https://github.com/feikegeerts/meal-maestro` and click **Fork**.
2. In PowerShell, clone **your fork** (replace `<your-github-username>`):
   ```powershell
   Set-Location "$HOME\Projects"
   git clone https://github.com/<your-github-username>/meal-maestro.git
   Set-Location meal-maestro
   pnpm install
   ```
   If Git opens a browser asking you to sign in to GitHub, sign in. That is Git Credential Manager storing your login on Windows.
3. Create your local environment file:
   ```powershell
   Copy-Item .env.example .env.local
   ```
4. Open the project in VS Code:
   ```powershell
   code .
   ```
   Edit `.env.local` in VS Code (or run `notepad .env.local`) as you complete the steps below. Save after each change; if the dev server is running, restart it after changing env values.

> For a personal fork you can use the `main` branch. The original repo's `preview` → `main` release process is only needed if you plan to contribute changes back upstream.

---

## 4. Neon: database and sign-in (required)

Neon provides both the Postgres database and the authentication service (Neon Auth / Better Auth).

1. Create a free account at [console.neon.tech](https://console.neon.tech) and create a **project** (pick a region near you).
2. Open your project's **Connect** dialog, copy the Postgres connection string, and put it in `.env.local`:
   ```env
   DATABASE_URL=postgresql://...@...neon.tech/...?sslmode=require
   ```
   If migrations ever fail to connect, try the direct/unpooled connection string from the same dialog.
3. In the Neon Console open your project's **Better Auth** page (in some UI versions labelled **Auth**) and click **Enable Auth**.
4. Copy the **Auth URL** from the Better Auth/Auth page (Settings → Better Auth → Project Info) into `.env.local`:
   ```env
   NEON_AUTH_BASE_URL=https://ep-xxxx.neonauth.<region>.aws.neon.tech/neondb/auth
   ```
5. Generate a cookie secret in PowerShell and put it in `.env.local`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
   ```env
   NEON_AUTH_COOKIE_SECRET=<paste generated string>
   ```
6. Configure sign-in methods on the same Neon Auth/Better Auth page:
   - **Email + password:** enable sign-up/sign-in with email. If email verification at sign-up is enabled and you have not configured an email provider in Neon Auth, either turn verification off for personal use or configure an email provider. The app's login page supports email/password sign-up and Google.
   - **Google:** optional — see section 4A.
7. Apply the repo's database migrations (run from the repo root, where `.env.local` lives):
   ```powershell
   pnpm db:migrate
   ```
   This creates the app tables. Neon Auth manages its own `neon_auth` tables.
8. Set `NEXT_PUBLIC_APP_URL=http://localhost:3000` in `.env.local`. Localhost is pre-approved as a trusted origin by Neon Auth.

### 4A. Optional: "Sign in with Google" (Google Cloud account)

Skip this if you are happy with email + password login. The Google button will not work until this is configured.

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project (for example `Meal Maestro`).
2. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External**.
   - Fill in app name and support email.
   - If the app stays in **Testing** mode, add your own Google account under **Test users**.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized redirect URIs:** add exactly
     ```text
     {NEON_AUTH_BASE_URL}/callback/google
     ```
     Example:
     ```text
     https://ep-xxxx.neonauth.us-east-1.aws.neon.tech/neondb/auth/callback/google
     ```
     Use your real `NEON_AUTH_BASE_URL` value. Do **not** put `http://localhost:3000` here — the callback goes to Neon Auth, not directly to your app.
   - **Authorized JavaScript origins:** add `http://localhost:3000` and, later, your production Vercel URL (add the Neon Auth origin if Google asks for it).
4. Copy the **Client ID** and **Client secret**.
5. In the Neon Console → Better Auth/Auth → **Providers** → **Google**, paste the Client ID and secret.
   - If Neon currently shows shared Google keys and won't let you edit them, remove the Google provider, then add Google again with your own Client ID and secret.
6. Wait a few minutes for Google settings to propagate, then test the Google button. A `redirect_uri_mismatch` error means the redirect URI in Google Cloud does not exactly match `{NEON_AUTH_BASE_URL}/callback/google`.

---

## 5. Optional services

### OpenAI (AI chat and nutrition estimates)

1. Create an account at [platform.openai.com](https://platform.openai.com), add a small amount of billing credit, and create an API key at **API keys**.
2. Add it to `.env.local`:
   ```env
   OPENAI_API_KEY=sk-...
   ```
3. Without this key, login and recipe CRUD still work, but AI chat and nutrition requests fail. The app also has a per-user monthly spend cap in `src/config/usage-limits.ts` (`MONTHLY_SPEND_CAP_USD`) to limit cost.

### Cloudflare R2 (recipe images)

1. Create a free [Cloudflare](https://dash.cloudflare.com) account and open **R2 Object Storage** (Cloudflare may ask for a payment method even for the free tier).
2. Create a bucket named `meal-maestro-images` (or your own name; match `R2_BUCKET_NAME`).
3. In the bucket settings, enable public access:
   - easiest: enable the **R2.dev subdomain** public URL; or
   - connect a custom domain.
   Copy the public URL (for example `https://pub-xxxx.r2.dev`) into `R2_PUBLIC_URL`.
4. Go to **R2 → Manage R2 API Tokens → Create API token** with **Object Read & Write** access limited to that bucket. Copy the **Access Key ID** and **Secret Access Key**.
5. Fill in `.env.local`:
   ```env
   R2_ENDPOINT=https://<YOUR_CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET_NAME=meal-maestro-images
   R2_PUBLIC_URL=https://pub-xxxx.r2.dev
   ```
   The Cloudflare Account ID is shown on the R2 overview page / dashboard URL.
6. If you use a custom R2 domain that is not `*.r2.dev` or `images.meal-maestro.com`, update `images.remotePatterns` in `next.config.ts` to allow that hostname.
7. Without R2 values, image endpoints fail and recipe deletion can error because `ImageService` is constructed before deleting a recipe. You can ask your AI to make `ImageService` optional if you do not want images, or configure R2 for the full experience.

### Resend (admin usage alerts)

1. Create a free account at [resend.com](https://resend.com), create an API key, and configure a sender address/domain (or use Resend's test sender, which usually only sends to your own account email).
2. Add to `.env.local`:
   ```env
   RESEND_API_KEY=re_...
   RESEND_FROM_EMAIL=noreply@your-domain-or-onboarding-address
   RESEND_REPLY_TO=you@example.com
   ```
3. The app validates these three values when email-using/AI routes load. If you are not setting up Resend yet, use placeholder values locally (for example `RESEND_API_KEY=re_placeholder`, `RESEND_FROM_EMAIL=noreply@example.com`, `RESEND_REPLY_TO=noreply@example.com`) — the app will start, but real alert emails will not send.
4. Alert emails currently go to `info@meal-maestro.com` in `src/config/usage-limits.ts` (`ALERT_RECIPIENTS`). Change that to your own address if you configure Resend.

---

## 6. Start and verify locally

From the repo root in PowerShell:

```powershell
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. To stop the server, press `Ctrl+C` in PowerShell.

1. Click **Sign in**, create an account with email/password (or Google if configured).
2. Open the recipes page and create a test recipe.
3. If you configured OpenAI, try the AI chat. If you configured R2, try adding an image.

Useful checks:

```powershell
pnpm verify      # type-check + lint + unit tests + integration tests
pnpm test        # unit tests only (Vitest)
```

### Optional: make yourself an admin

Admin features (usage dashboard) require `role = 'admin'`. The profile row is created after your first sign-in. In the Neon Console **SQL Editor** run:

```sql
UPDATE user_profiles
SET role = 'admin'
WHERE email = 'your@example.com';
```

Then visit `/en/admin` (or `/nl/admin`). There is no automatic admin bootstrap.

---

## 7. Optional: deploy to Vercel

Only needed if you want the app online. You can develop locally without Vercel.

1. Create a free [Vercel](https://vercel.com) account (signing in with GitHub is easiest).
2. In Vercel choose **Add New → Project** and import your fork. Keep the Next.js framework preset and make sure the Node.js version is **24.x**.
3. Add environment variables in the Vercel project **Settings → Environment Variables** (Production, and Preview if used). Use the same names as `.env.example`, with production values:
   - `NEXT_PUBLIC_APP_URL=https://<your-project>.vercel.app` (or your custom domain)
   - `DATABASE_URL`, `NEON_AUTH_BASE_URL` (same Neon project/branch)
   - `NEON_AUTH_COOKIE_SECRET` — generate a fresh production secret
   - `OPENAI_API_KEY`, `R2_*`, `RESEND_*` as applicable
4. Deploy.
5. **Important:** add your deployed origin to Neon Auth trusted domains, otherwise sign-in fails with an `Invalid origin` error. In the Neon Console open the project's Auth/Better Auth settings for the branch and add `https://<your-project>.vercel.app` under Domains/Trusted domains. Localhost is pre-approved automatically.
6. If you use a Google login, also add the production URL to the Google OAuth client's Authorized JavaScript origins if Google asks for it. The redirect URI remains `{NEON_AUTH_BASE_URL}/callback/google`.
7. Vercel preview deployments use a different URL each time; add preview domains as trusted domains in Neon Auth (or disable preview deployments / use a stable domain) if sign-in on previews matters.
8. GitHub Actions in this repo run tests on pushes/PRs. The deploy/release jobs are guarded to the original upstream repository; for your own deployment use Vercel's Git integration (or set up your own Vercel secrets and remove the repository guard). `vercel.json` turns Git deployments off for a branch named `preview`, because upstream deploys that branch through GitHub Actions; remove that entry if you want Vercel to deploy your own `preview` branch.

---

## 8. Working with an AI assistant

Start your AI chat with something like:

> Read `AGENTS.md` and `docs/fork-setup.md` before making changes. I am a non-developer working on my own fork of Meal Maestro. Ask me before changing authentication, deployment, or environment setup. Never commit `.env.local` or print secrets. Run the relevant checks before finishing.

- **Copilot in VS Code** reads `.github/copilot-instructions.md` and `AGENTS.md`.
- **Claude Code** reads `CLAUDE.md`, which imports `AGENTS.md`.
- Do not paste real API keys into AI chat if you can avoid it; use placeholders when asking for help with config.
- Never let the AI run commands against the original maintainer's database or production environment. Your `.env.local` should point only to your own Neon project.
- If your AI needs an account created (Neon, Google Cloud, Cloudflare R2, OpenAI, Resend, Vercel), it should ask you to do that step in the browser and then tell you which value to paste into `.env.local`.
- Keep your project outside OneDrive, and close running dev servers before letting an AI run `pnpm install`.

---

## 9. Fork customization notes

These are maintainer-specific defaults that may be worth changing in your fork:

- `next.config.ts`: `images.remotePatterns` allows `images.meal-maestro.com` and `**.r2.dev`. To open the dev server under another host than localhost, set `ALLOWED_DEV_ORIGINS` in `.env.local`.
- Branding/contact strings and fallback URLs (`https://meal-maestro.com`) appear in `src/app/layout.tsx`, `src/lib/seo/`, `src/messages/`, and email locales/templates; set `NEXT_PUBLIC_APP_URL` to your own URL to avoid wrong canonical/SEO links.
- Alert recipient: `src/config/usage-limits.ts` → `ALERT_RECIPIENTS`.
- Manifest/branding: `public/manifest.json`.
- Old maintainer-specific instructions about pulling env vars with `npx vercel env pull` only work for someone with access to the original Vercel project — use `.env.example` + this guide instead.

---

## 10. Windows troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| `'pnpm' is not recognized as the name of a cmdlet...` | Terminal opened before install / npm global bin not in PATH | Close and reopen PowerShell; run `npm install -g pnpm@12.30.1` again; check `Get-Command pnpm`. |
| `pnpm.ps1 cannot be loaded because running scripts is disabled` | PowerShell execution policy blocks npm/pnpm scripts | Run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`, confirm, reopen PowerShell. |
| `node` is not recognized | Node.js not on PATH | Reinstall Node.js 24 with **Add to PATH**, then reopen PowerShell. |
| `pnpm install` fails with `EPERM` / file in use | Project inside OneDrive, or VS Code/dev server has files locked | Move the project outside OneDrive (e.g. `C:\Users\<you>\Projects\meal-maestro`), close VS Code/dev servers, delete `node_modules` (`Remove-Item -Recurse -Force node_modules`), run `pnpm install` again. |
| Windows asks which app to use for `pnpm` / script opens in Notepad | `pnpm.cmd` not used or execution policy issue | Use PowerShell as above; check `Get-Command pnpm` returns the `.cmd`/`.ps1` in `%APPDATA%\npm`. |
| `git push` asks for GitHub username/password or fails auth | Git credentials not configured | Sign in through the browser prompt from Git Credential Manager, use GitHub Desktop, or install GitHub CLI (`winget install --id GitHub.cli`, then `gh auth login`). |
| `Copy-Item : Cannot find path '.env.example'` | Running PowerShell from the wrong folder | `Set-Location` into the cloned repo folder (the one containing `package.json` and `.env.example`), then run the command. |
| `RESEND_API_KEY environment variable is required` on startup / AI route | Resend env vars missing | Add real Resend values or local placeholders (see section 5). |
| `Missing required R2 configuration` when uploading/deleting recipes | R2 env vars missing | Configure Cloudflare R2 values (section 5), or ask AI to make image handling optional. |
| Google login shows `redirect_uri_mismatch` | Wrong Google redirect URI | In Google Cloud, set the exact URI `{NEON_AUTH_BASE_URL}/callback/google`; wait a few minutes. |
| Login fails with `Invalid origin` after deploying | Deployment URL not trusted by Neon Auth | Add `https://your-app.vercel.app` to Neon Auth trusted domains and ensure `NEXT_PUBLIC_APP_URL` matches. |
| Google button fails locally, email/password works | Google provider not configured in Neon Auth | Configure Google in Neon Console (section 4A) or use email/password. |
| Email/password sign-up asks for verification / doesn't log in | "Verify at Sign-up" enabled without email provider | Configure an email provider in Neon Auth, or disable verification for personal use. |
| `pnpm db:migrate` connection error | Wrong/missing `DATABASE_URL` or `.env.local` in wrong folder | Copy the connection string from Neon, include `?sslmode=require`, try direct (unpooled) string, run from repo root. |
| AI chat returns errors / no response | Missing/invalid `OPENAI_API_KEY` or no credit | Create a key and add billing credit; restart `pnpm dev` after changing `.env.local`. |
| Images broken / uploads fail | R2 public URL/API token/endpoint wrong or public access off | Recheck R2 values and public access setting; ensure hostname allowed in `next.config.ts` if custom domain. |
| GitHub Actions checks fail on my fork after pushing | Deploy/release jobs need upstream Vercel secrets (guarded for forks); or a test failed | Only CI test jobs should run on forks; inspect the failing test or run `pnpm verify` locally. |
| App errors about missing env after edits | Dev server needs restart after `.env.local` changes | Stop `pnpm dev` with `Ctrl+C` and run `pnpm dev` again; check `.env.local` matches `.env.example`. |
