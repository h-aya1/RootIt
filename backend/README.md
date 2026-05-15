# RootIt — Backend

Hono API server. Handles auth, diagnosis, and user management. Runs on Node.js with TypeScript.

---

## Responsibilities

- **Auth** — register, login, token refresh, logout with DB-invalidated refresh tokens
- **Diagnosis** — runs the rule engine, escalates to AI if needed, persists results, handles share links
- **User** — profile, AI provider + encrypted key management, account deletion
- **Public** — unauthenticated route for shared diagnosis pages

---

## Folder structure

```
src/
  index.ts              — Hono app entry, mounts all routes, CORS, JSON error handler
  config/
    env.ts              — Zod env validation (process exits if any var missing)
    jwt.ts              — signAccessToken / signRefreshToken / verifyToken
    crypto.ts           — AES-256-GCM encrypt / decrypt for stored API keys
  db/
    schema.ts           — Drizzle schema (single source of truth)
    index.ts            — pg Pool + Drizzle client export
    migrate.ts          — migration runner used at deploy time
  diagnosis/
    rules.ts            — pure rule engine, zero side effects, fully testable
  ai/
    prompts.ts          — all AI prompts as exported constants (never inline)
    ai.service.ts       — routes to Groq / OpenAI / Anthropic based on provider
  middleware/
    auth.ts             — JWT middleware, injects userId into Hono context
  routes/
    auth.ts             — POST /auth/register|login|refresh|logout
    diagnosis.ts        — POST|GET /diagnosis, GET /diagnosis/:id, POST /diagnosis/:id/share
    user.ts             — GET /user/me, PATCH /user/provider, DELETE /user
    public.ts           — GET /public/:slug (no auth)
```

---

## Environment variables

Copy `.env.example` to `.env` and fill in all values. **The server will not start if any variable is missing or empty.**

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | Access token signing secret — 64 random bytes as hex |
| `JWT_REFRESH_SECRET` | ✅ | Refresh token signing secret — 64 random bytes as hex |
| `ENCRYPTION_KEY` | ✅ | AES-256 key for stored API keys — 32 random bytes as hex |
| `JWT_EXPIRES_IN` | ✅ | Access token TTL (e.g. `15m`) |
| `JWT_REFRESH_EXPIRES_IN` | ✅ | Refresh token TTL (e.g. `30d`) |
| `WEB_APP_ORIGIN` | ✅ | CORS allowed origin — your Vercel URL in production |
| `EXTENSION_ID` | ✅ | Chrome extension ID from `chrome://extensions` |
| `PORT` | ✅ | Port to listen on (default `8080`) |
| `NODE_ENV` | ✅ | `development` or `production` |

---

## Generating secrets

You need three secrets before the server will start. Run these in your terminal — they use Node.js built-in `crypto` so they work on Windows, macOS, and Linux with no extra tools:

```bash
# JWT_SECRET  (64 bytes → 128 hex chars)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# JWT_REFRESH_SECRET  (64 bytes → 128 hex chars)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# ENCRYPTION_KEY  (32 bytes → 64 hex chars)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run each command separately and paste the output into the matching variable in your `.env`. Never reuse the same value for `JWT_SECRET` and `JWT_REFRESH_SECRET`.

> **If you have OpenSSL installed** (macOS / Linux / Git Bash on Windows):
> ```bash
> openssl rand -hex 64   # for JWT secrets
> openssl rand -hex 32   # for ENCRYPTION_KEY
> ```

---

## DATABASE_URL format

For a local PostgreSQL install:
```
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/rootit
```

For Railway (copy the connection string directly from the Railway dashboard — it will look like):
```
DATABASE_URL=postgresql://postgres:xxxx@roundhouse.proxy.rlwy.net:12345/railway
```

The common mistake is leaving `host` in the URL literally — `@host:5432` is a placeholder, not a valid hostname. It must be `localhost` for local or the Railway proxy hostname for production.

---

## Scripts

```bash
npm run dev          # tsx watch — hot reload during development
npm run build        # tsc compile to /dist
npm run start        # run compiled output (production)
npm run db:generate  # generate Drizzle migration files
npm run db:migrate   # apply pending migrations
npm run db:push      # push schema directly (dev shortcut, skips migration files)
npm run db:studio    # open Drizzle Studio in browser
```

---

## API routes

### Auth

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | No | Create account, returns access + refresh token |
| POST | `/auth/login` | No | Returns access + refresh token |
| POST | `/auth/refresh` | No | Exchange refresh token for new access token |
| POST | `/auth/logout` | Yes | Deletes refresh token from DB |

### Diagnosis

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/diagnosis` | Optional | Run diagnosis, save result |
| GET | `/diagnosis` | Yes | Paginated history for current user |
| GET | `/diagnosis/:id` | Yes | Single diagnosis |
| POST | `/diagnosis/:id/share` | Yes | Generate public share link |

### User

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/user/me` | Yes | Current user (no API key in response) |
| PATCH | `/user/provider` | Yes | Update AI provider + encrypted key |
| DELETE | `/user` | Yes | Delete account and all diagnoses |

### Public

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/public/:slug` | No | Shared diagnosis by slug |

---

## Diagnosis rule engine

Lives in `src/diagnosis/rules.ts`. Pure functions only — no DB calls, no side effects.

```ts
diagnose(
  consoleErrors: string[],
  networkRequests: NetworkRequestRecord[],
  expected: string,
  actual: string,
  codeSnippet?: string
): DiagnosisResult
```

Rules run in priority order. First match with `high` or `medium` confidence wins. If nothing matches, the result has `matched: false` and the AI layer takes over.

**Console rules (priority order):**
1. `Cannot read properties of undefined` → State/Timing Issue
2. `Cannot read properties of null` → Null Reference
3. `CORS` → Backend Configuration
4. `404` in network → Missing Endpoint
5. `401` / `403` → Auth Issue
6. `net::ERR_CONNECTION_REFUSED` → Server Not Running
7. `TypeError: X is not a function` → Type Mismatch
8. `Maximum update depth exceeded` → Infinite Re-render
9. `SyntaxError` in fetch context → JSON Parse Failure
10. `Failed to fetch` → Network/CORS Issue

**Network pattern rules:**
- Same endpoint 10+ times in under 30s → Dependency Loop
- Any request pending 30+ seconds → Hanging Request
- 200 response but still broken → Response Handling Issue
- Request never fires → Handler Not Attached
- 500 response → Server Error

**User-reported text rules:**
- "used to work" / "worked before" → git diff prompt
- Zero errors + broken → Silent Failure
- "works locally" + "production" → Environment Issue
- Works in one browser, not another → Browser Compatibility

---

## AI layer

Called only when `matched: false` or `confidence: 'low'`.

File: `src/ai/ai.service.ts`

- **Groq** — `llama-3.3-70b-versatile` (free tier, recommended for users)
- **OpenAI** — `gpt-4o-mini`
- **Anthropic** — `claude-haiku-4-5-20251001`

The API key is decrypted from the database immediately before use and never stored in memory beyond the single request.

---

## Database schema

Defined in `src/db/schema.ts` via Drizzle. Three tables:

- `users` — auth credentials + encrypted AI provider key
- `diagnoses` — full diagnosis record including captured data and result
- `refreshTokens` — one row per active session, deleted on logout

---

## Security notes

- API keys are encrypted with AES-256-GCM. The IV and auth tag are stored alongside the ciphertext. The raw key is never returned from any endpoint.
- JWT secrets must be ≥64 bytes of entropy — the Zod schema enforces minimum length.
- CORS is locked to `WEB_APP_ORIGIN` and `chrome-extension://${EXTENSION_ID}` only.
- All route bodies are validated with Zod before any business logic runs.
