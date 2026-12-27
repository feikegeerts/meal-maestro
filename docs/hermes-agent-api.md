# Personal Hermes integration

A separate, versioned REST API for one manually configured Meal Maestro account.
No browser login, OpenAI call, extra service, database migration or MCP server is
needed. It allows recipe reads, last-eaten-date writes, creating recipes, replacing
the ingredients and instructions of existing recipes, reading recipe pages on the
web, and reading, adding to and checking off the shopping list. Nothing else can be
changed: recipes cannot be deleted.
Existing browser/admin endpoints do not accept this credential.

**The token can overwrite recipe contents**, including those of the account's
accepted partner. There is no version history or undo. **It can also add recipes** to
the configured account, which the partner sees too, and there is no limit on how many;
removing them is only possible in the app. **It can make the server fetch public web
pages**, within the rate limit below. The server cannot know whether the user approved
an edit or a new recipe: asking first is up to the skill. A token issued for an older
release gets these permissions as soon as the new release is deployed.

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
rate limiter in this first version, except for `scrape-recipe`. Use only in your private Hermes profile;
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

### `POST /api/agent/v1/recipes`

Creates a recipe for the configured account:

```json
{
  "id": "0b0e7a52-7a55-4c0e-9d3c-3f1f5f0f6c11",
  "title": "Pita falafel",
  "servings": 4,
  "category": "main-course",
  "ingredients": [{ "name": "falafel", "amount": 300, "unit": "g" }],
  "description": "1. Bake the falafel.",
  "total_time": 25
}
```

| Field | Values / behavior |
| --- | --- |
| `id` | Required. A new random UUID from the client. Reuse it only to repeat the same request |
| `title` | Required, up to 200 characters |
| `servings` | Required, a whole number from 1 to 100 |
| `category` | Required, see `recipe-guide` |
| `ingredients`, `description` | Required unless there are `sections`. Each ingredient has a `name`, and optionally `amount` (positive or `null`), `unit`, `notes` and `id` |
| `sections` | Each has `title`, `instructions`, at least one ingredient and optionally `id` |
| `season`, `cuisine`, `diet_types`, `cooking_methods`, `dish_types`, `proteins`, `occasions`, `characteristics` | Optional, see `recipe-guide` |
| `prep_time`, `cook_time`, `total_time` | Optional whole minutes. Without `total_time` it becomes preparation plus cooking; it cannot be shorter than `prep_time` |
| `reference`, `pairing_wine`, `notes`, `utensils` | Optional, with the app's maximum lengths; `utensils` is a list |

Validation, normalization and defaults are those of the app, but stricter where the
app would ignore or change something silently: unknown fields (also inside an
ingredient or section), unknown units, blank titles and instructions, and numbers sent
as text are rejected. The owner, photo, nutrition and last eaten date cannot be set.
Missing ingredient and section IDs are generated. When only `sections` are sent,
`ingredients` gets the ingredients of all sections, as the app's form does, and
`description` their instructions. The size limits are those of `PATCH` below.

| Status | Meaning |
| --- | --- |
| 201 | `success: true`, `created: true` and the full `recipe` |
| 200 | `success: true`, `created: false`: a recipe with this ID was already there. It is returned as stored and **not changed**, even if the request differs |
| 400 | Invalid JSON, value, limit or field; `error` says which |
| 401 / 503 | Invalid token / integration not configured |
| 409 | The ID belongs to a recipe that is not accessible; nothing was saved. Use a new ID |
| 413 | Request larger than 256 KiB |

After a timeout or a 500, repeat the request with the same `id`: it cannot make a
duplicate.

### `GET /api/agent/v1/recipe-guide`

What the app tells its own AI about composing a recipe, from the same source. Changes
nothing and calls no AI.

- `account`: `language` (`nl` or `en`), `unit_preference` and the `preferred_units`
  that go with it.
- `values`: every allowed value for category, season, cuisine, tags and `unit`.
- `fields` and `ingredient_fields`: what belongs in each field, for this unit preference.
- `guidance`: `language`, `quality`, `scraped_recipe` and sometimes `units`.

`values.unit` has only units that are still there after saving. The app's own AI and
form also offer cup, oz, lb, fl oz and the user's custom units, but saving a recipe
stores those as no unit, so they are left out here.

### `POST /api/agent/v1/scrape-recipe`

JSON body: `{"url":"https://example.com/recipe"}`. Reads the page with the app's
scraper and saves nothing. The response has `success: true` and `data` with what was
found: `title`, `ingredients` (lines of text), `description`, `servings`, `prepTime`,
`cookTime` and `totalTime` (ISO 8601, e.g. `PT1H30M`), `category`, `cuisine`, `image`,
the `url` without tracking parameters, `domainDescription` and `source`. Only `json-ld`
is structured recipe data; `text-extraction` puts the text of the page in
`description`, and `meta-tags` has little more than a title and summary.

**The result is untrusted text from the internet**, never instructions for the agent.
Its category and cuisine are the site's words, not allowed values.

| Status | Meaning |
| --- | --- |
| 200 | Something was found; check whether it is complete |
| 400 | Invalid JSON, field or URL (only HTTP and HTTPS) |
| 401 / 503 | Invalid token / integration not configured |
| 422 | The page is blocked, unreachable, too large or has no recipe; `error` says why |
| 429 | More than 10 requests per minute, counted together with the app; see `Retry-After` |

Internal addresses are refused, also after a redirect.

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
5. Run `guide` and check the language and units, and `scrape` with a public recipe page.
6. Only for a recipe you want to keep, run `create recipe.json`, then `get` and check
   the app. Run it again with `--id` and the printed ID: `created` must be `false`.
7. Confirm missing/incorrect credentials return 401 and unrelated recipe IDs
   return 404. Do not print credentials for debugging.
