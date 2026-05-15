# RootIt

> Fix your question before you ask it.

Developers waste hours telling their AI agent the same vague thing over and over because they don't actually know what's broken. RootIt captures what's happening in your browser — console errors, network failures, timing patterns — runs it through a rule engine, and hands you a precise, paste-ready question.

**RootIt does not fix your bug. It fixes your question.**

---

## Monorepo structure

```
/rootit
  /backend    — Hono API server (Node.js, TypeScript)
  /web        — Next.js 14 web companion app
  /extension  — Chrome Extension (Manifest V3, vanilla JS)
```

Each package is fully independent with its own `package.json`, `tsconfig.json`, and `README.md`.

---

## How it works

1. The Chrome extension passively captures console errors and network requests on every tab.
2. When you're stuck, open the popup, describe what you expected and what happened, and click **Diagnose**.
3. The backend runs a priority-ordered rule engine against the captured data.
4. If no rule matches confidently, the context is escalated to your chosen AI provider (Groq, OpenAI, or Anthropic).
5. You get a category badge, a specific place to look, and a ready-to-paste AI question.
6. If you're logged in, every diagnosis syncs to the web app for history and sharing.

---

## Tech stack

| Layer | Technology |
|---|---|
| Web app | Next.js 14 (App Router), Tailwind CSS, Geist font |
| Backend | Hono, Node.js, TypeScript |
| ORM | Drizzle ORM |
| Database | PostgreSQL (Railway) |
| Auth | JWT (access 15m + refresh 30d) + bcrypt, hand-rolled |
| Extension | Vanilla JS, Manifest V3 |
| AI providers | Groq (llama-3.3-70b), OpenAI (gpt-4o-mini), Anthropic (claude-haiku-4-5) |
| Deploy | Vercel (web) + Railway (backend + DB) |

---

## Prerequisites

- Node.js 20+
- A PostgreSQL database (Railway recommended)
- At least one AI provider API key (Groq has a free tier)

---

## Local development

### 1. Clone the repo

```bash
git clone https://github.com/your-handle/rootit.git
cd rootit
```

### 2. Start the backend

```bash
cd backend
cp .env.example .env        # fill in DATABASE_URL, JWT secrets, ENCRYPTION_KEY
npm install
npm run db:push             # create tables in your Postgres instance
npm run dev                 # starts on :8080
```

See [`/backend/README.md`](./backend/README.md) for full env var reference.

### 3. Start the web app

```bash
cd web
cp .env.example .env.local  # set NEXT_PUBLIC_API_URL=http://localhost:8080
npm install
npm run dev                 # starts on :3000
```

See [`/web/README.md`](./web/README.md) for page structure and auth flow.

### 4. Load the Chrome extension

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `/extension` folder
4. Copy your extension ID from the extensions page
5. Paste it into `backend/.env` as `EXTENSION_ID`

See [`/extension/README.md`](./extension/README.md) for architecture details.

---

## Deployment

| Target | Service | Notes |
|---|---|---|
| Backend | Railway | Set all env vars from `.env.example`, set `NODE_ENV=production` |
| Database | Railway PostgreSQL | `DATABASE_URL` auto-injected if you add the plugin |
| Web app | Vercel | Set `NEXT_PUBLIC_API_URL` to your Railway backend URL |

After deploying: update `WEB_APP_ORIGIN` on the backend to your Vercel URL to keep CORS tight.

---

## Security

- User API keys are encrypted with AES-256-GCM before being stored. The raw key is never logged or returned from the API.
- JWT secrets are validated at server startup — the process exits if they are missing.
- Refresh tokens are stored in the database and deleted on logout.
- CORS is locked to the web app origin and your extension ID only.

---

## License

MIT
