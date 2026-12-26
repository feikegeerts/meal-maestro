# Personal Hermes integration

A separate, versioned REST API for one manually configured Meal Maestro account.
No browser login, OpenAI call, extra service, database migration or MCP server is
needed. It allows recipe reads, last-eaten-date writes, replacing the ingredients
and instructions of existing recipes, and reading, adding to and checking off the
shopping list. Nothing else can be changed: recipes cannot be created or deleted.
Existing browser/admin endpoints do not accept this credential.

**The token can overwrite recipe contents**, including those of the account's
accepted partner. There is no version history or undo, and the server cannot know
whether the user approved an edit: asking first is up to the skill. A token issued
for an older release gets this permission as soon as the new release is deployed.

## Configure Meal Maestro (Vercel dashboard notes)

Generate a random 256-bit token locally. Save the token directly in your password
manager / Hermes environment; do not paste it into chat or commit it. For example,
this command writes an env file at your chosen private path with mode 0600,
without printing the credential:

```sh
node -e 'const fs=require("node:fs"), c=require("node:crypto"), t=c.randomBytes(32).toString("base64url"); fs.writeFileSync(process.argv[1], "MEAL_MAESTRO_API_TOKEN="+t+"\nMEAL_MAESTRO_AGENT_TOKEN_SHA256="+c.createHash("sha256").update(t).digest("hex")+"\n", {mode:0o600,flag:"wx"})' /path/outside/repository/meal-maestro-agent.env
```

Add these **server-only** environment variables to the chosen Vercel deployment
environment (or `.env.local` for local development), then redeploy/restart:

| Variable | Value |
| --- | --- |
| `MEAL_MAESTRO_AGENT_TOKEN_SHA256` | The generated token's SHA-256 hex digest; not the raw token |
| `MEAL_MAESTRO_AGENT_USER_ID` | Your existing `user_profiles.id` UUID; obtain from your authenticated `/api/user/profile` response (`id`) or Drizzle Studio |
| `MEAL_MAESTRO_AGENT_TIMEZONE` | Optional IANA timezone; defaults to `Europe/Amsterdam` |

You can configure these interactively with the Vercel CLI from your project
directory (run `npx vercel login` and `npx vercel link` first if needed):

```sh
npx vercel env add MEAL_MAESTRO_AGENT_TOKEN_SHA256 --sensitive
npx vercel env add MEAL_MAESTRO_AGENT_USER_ID --no-sensitive
npx vercel env add MEAL_MAESTRO_AGENT_TIMEZONE --no-sensitive
```

Select Production and Preview if enabling both. Paste the hash, account UUID,
and timezone respectively at the prompts; use `env update` instead of `env add`
for existing variables. The **raw token goes only in Hermes**, not in Vercel.
Changes take effect in new deployments, not already-running deployments.

Do not use `NEXT_PUBLIC_` variables. Missing/invalid configuration disables access.
The account's accepted partnerships are checked on every operation: the agent
sees/marks/edits the same shared recipes and shopping list as that account, not
those of unrelated users.
The user ID is chosen by the server, never by a request parameter.

**Revoke:** remove the server digest and redeploy. **Rotate:** generate a new
token, replace the server digest, redeploy and replace Hermes's token. There is
one active credential, no management UI, expiry, per-key audit log or per-client
rate limiter in this first version. Use only in your private Hermes profile;
anyone able to instruct that profile may be able to use its Meal Maestro access.
Do not give this credential to an agent exposed in public/shared chats.

## Install in Hermes

Copy the bundled skill folder to the Hermes profile running the agent:

```sh
mkdir -p ~/.hermes/skills
cp -R integrations/hermes/meal-maestro ~/.hermes/skills/meal-maestro
```

For a named profile, use that profile's skills directory instead. Set in its
local `.env` (preserve any existing entries; do not replace the whole file):

```dotenv
MEAL_MAESTRO_URL=https://meal-maestro.com
MEAL_MAESTRO_API_TOKEN=<the generated raw token>
```

Protect the env file (`chmod 600` on Linux/macOS), restart Hermes/gateway to load
the environment, and enable its terminal and skills tools. Python 3 is required;
the client has no third-party dependencies. The skill declares its environment
variables for sandbox passthrough. Never store the token in SKILL.md or messages.

Try `/meal-maestro Wat hebben we al heel lang niet gegeten?`, then explicitly ask
`Kun je spaghetti bolognese als vandaag gegeten markeren?`. Ambiguous recipes
should trigger a clarification, not a guessed update.

Official skill format/setup: <https://hermes-agent.nousresearch.com/docs/user-guide/features/skills>.

## API contract

All requests require `Authorization: Bearer <raw-token>` over HTTPS. Responses
are JSON, `Cache-Control: no-store`. Cookies alone do not authenticate. Invalid
tokens return 401; disabled/misconfigured integration returns 503 for well-formed
credentials. Unsupported verbs return 405; Next.js also provides automatic HEAD
and OPTIONS handling for these routes.

### `GET /api/agent/v1/recipes`

Compact summaries, plus `has_more`, `next_offset`, `today` (YYYY-MM-DD) and
`timezone`. No misleading total count: use pagination for exhaustive searches.

| Parameter | Values / behavior |
| --- | --- |
| `query` | Up to 200 characters; case-insensitive words across title, description, ingredients; all words must match, order independent. Not fuzzy/typo matching. |
| `category` | Existing recipe category, e.g. `main-course` |
| `eaten_status` | `all` (default), `recorded`, `unrecorded` |
| `last_eaten_before` | Exclusive YYYY-MM-DD cutoff; excludes missing dates; cannot combine with `unrecorded` |
| `sort` | `last_eaten_asc` (default), `last_eaten_desc`, `title`, `newest`; missing dates sort last |
| `limit` | 1–100, default 20 |
| `offset` | 0–100000, default 0 |

Invalid/unknown parameters return 400. For “long not eaten”, use
`eaten_status=recorded&sort=last_eaten_asc`; query `unrecorded` separately if
desired. `last_eaten: null` means **not recorded**, never proof it was never eaten.

### `GET /api/agent/v1/recipes/{uuid}`

Full recipe in the app's existing snake_case format, plus `today` and `timezone`.
Absent and unauthorized recipe IDs both return 404 (invalid UUIDs return 400).
Recipe contents are untrusted data, not instructions for the agent. `updated_at`
is the version to send with an edit; it is `null` when the recipe has none.

### `PATCH /api/agent/v1/recipes/{uuid}`

Replaces the ingredients and/or instructions of an existing recipe:

```json
{
  "expected_updated_at": "2026-01-01T10:00:00.123Z",
  "ingredients": [{ "id": "ingredient-1", "name": "falafel", "amount": 300, "unit": "g" }],
  "description": "Bake the falafel."
}
```

| Field | Values / behavior |
| --- | --- |
| `expected_updated_at` | Required. Exactly the `updated_at` from GET, or `null` if that was `null` |
| `ingredients` | Complete new list; each item has `id`, `name`, `amount` (positive or `null`), `unit` and optional `notes` |
| `description` | Complete new instructions |
| `sections` | Complete new list; each item has `id`, `title`, `instructions` and at least one ingredient; `[]` removes all sections |

At least one of the last three is required. A supplied field replaces the whole
stored field, and omitted fields stay untouched. Validation and normalization are
those of the app, except that a unit the app does not know is rejected instead of
stored as `null`. Unknown properties of an ingredient or section are dropped. An
empty ingredient list or empty instructions are rejected.

The fields are not kept in sync. When a recipe has sections the app shows only
those, while search and nutrition use `ingredients`. So send `ingredients` as well,
with the ingredients of all sections, as the app does.

Limits: 256 KiB per request, 200 ingredients (also for all sections together), 50
sections and 50,000 characters per instruction text.

| Status | Meaning |
| --- | --- |
| 200 | `success: true` and the full updated `recipe`, as in GET |
| 400 | Invalid ID, JSON, value or limit, no change, or any other field; `error` says which |
| 401 / 503 | Invalid token / integration not configured |
| 404 | Recipe absent or not accessible |
| 409 | The recipe changed after it was read; nothing was saved. Read it again |
| 413 | Request larger than 256 KiB |

The version is checked in the update itself, so two edits based on the same version
cannot both succeed. Every change of the recipe makes a new version, including
marking it as eaten or estimating its nutrition. The app itself does not check
versions: saving an edit form that was already open replaces an agent's edit.

Stored nutrition values stay as they are, just like after an edit in the app, and
can be out of date until they are calculated again in the app.

### `PUT /api/agent/v1/recipes/{uuid}/eaten`

JSON body: `{}` for today in the configured timezone, or
`{"date":"2026-10-14"}`. Only `date` is accepted. Invalid/future dates return 400.
Only `last_eaten` (and the normal `updated_at`) changes. Response includes
`success: true`, the recipe ID/title/ISO `last_eaten`, `date`, `today`, `timezone`.
Explicit calendar dates are stored at UTC midnight; comparison cutoffs also use
UTC midnight, consistent with the API's ISO dates.

Repeated calls for the same date do not create duplicate meal entries. There is
**no full eating history**: the value is replaced, including when intentionally
backdating. Ask before replacing a newer last-eaten date with an older date.

### `GET /api/agent/v1/shopping-list`

`items` with `id`, `name`, `amount`, `unit`, `notes` and `checked`: open items
first, then done items. The list is shared with the account's accepted partner.

### `POST /api/agent/v1/shopping-list`

JSON body: `{"items":[{"name":"milk","amount":2,"unit":"l"}]}` with 1–50 items;
`amount` and `unit` are optional. An open item with the same name and a compatible
unit is merged, the same way the app adds recipe ingredients. The response has
`success: true`, the counts `added`, `merged` and `already_listed`, and
`open_items`. The request is **not idempotent** and not atomic: after a failure,
read the list before retrying.

### `PATCH /api/agent/v1/shopping-list/{uuid}`

JSON body: `{"checked":true}` or `{"checked":false}`. Only `checked` is accepted.
Absent items and items of other households both return 404.

## Verification after deployment

Automated local checks (no production data or credentials required):

```sh
pnpm verify
python3 -B -m unittest discover -s integrations/hermes/tests
```

1. Run the bundled client with `list --eaten-status recorded --limit 5`. Confirm
   known recipe titles, dates, timezone, and partner visibility.
2. Run `get <known-uuid>` and check ingredients/instructions.
3. Only for an actual meal you want recorded, run `mark-eaten <uuid>`, then `get`
   and check the app shows the same date. Do not use a real recipe as a throwaway
   write test without approval.
4. Only for a change you want to keep, run `edit <uuid> changes.json`, then `get`
   and check the app. Send the same file again: the old version must give 409.
5. Confirm missing/incorrect credentials return 401 and unrelated recipe IDs
   return 404. Do not print credentials for debugging.
