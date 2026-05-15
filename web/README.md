# RootIt — Web App

Next.js 14 (App Router) companion to the Chrome extension. Handles auth, onboarding, diagnosis history, sharing, and settings. Dark mode by default for authenticated pages; light mode for the landing page and auth.

---

## Folder structure

```
src/
  app/
    page.tsx                        — Landing page (light mode, public)
    layout.tsx                      — Root layout, Geist font, global CSS
    globals.css                     — Tailwind base + CSS custom properties
    not-found.tsx                   — 404 page
    (auth)/
      login/page.tsx                — Login form (light mode)
      signup/page.tsx               — Signup form (light mode)
    onboarding/
      page.tsx                      — 3-step onboarding wizard (dark mode, post-signup)
    (dashboard)/
      layout.tsx                    — Sidebar shell for all authenticated pages
      dashboard/page.tsx            — Recent diagnoses + empty state
      history/page.tsx              — Paginated full history
      diagnosis/[id]/page.tsx       — Full diagnosis detail
      settings/page.tsx             — Account, AI provider, danger zone
    shared/
      [slug]/page.tsx               — Public shared diagnosis (no auth required)
  lib/
    api.ts                          — Typed API client with auto token refresh
  middleware.ts                     — Edge middleware — redirects unauthenticated users
```

---

## Pages

### Landing (`/`)
Public, light mode. Hero with two CTAs, three problem cards, a live-looking mock diagnosis card, and a minimal footer.

### Auth (`/login`, `/signup`)
Light mode, centered card. Inline validation errors — never toast popups. Toggle between login and signup without a full page reload.

### Onboarding (`/onboarding`)
Runs once after first signup. Three full-screen steps:
1. Pick AI provider — Groq (free, recommended), OpenAI, or Anthropic
2. Paste API key — show/hide toggle, link to key generation docs
3. Install the extension — Chrome Web Store button, skip option

### Dashboard (`/dashboard`)
Dark mode. Left icon-only sidebar (tooltips on hover). Last 3 diagnoses as cards — category badge, summary, time ago, AI badge if used. Empty state if no diagnoses yet.

### History (`/history`)
Full paginated list. Same card style as dashboard.

### Diagnosis detail (`/diagnosis/[id]`)
Three sections:
1. **What you reported** — expected vs actual side by side, code snippet if provided
2. **What RootIt found** — captured errors and network patterns, monospace
3. **The diagnosis** — category, where to look, copy box for the AI question

Share button top-right generates a public link.

### Shared diagnosis (`/shared/[slug]`)
Same layout as the detail page, no sidebar, no auth. Banner at top linking back to the landing page. Safe to paste into GitHub issues.

### Settings (`/settings`)
Three sections: Account (email, change password), AI Provider (current shown, update triggers re-entry), Danger Zone (delete account with confirmation input).

---

## Environment variables

Copy `.env.example` to `.env.local`:

```bash
NEXT_PUBLIC_API_URL=http://localhost:8080
```

In production on Vercel, set this to your Railway backend URL.

---

## Scripts

```bash
npm run dev      # development server on :3000
npm run build    # production build
npm run start    # serve production build
npm run lint     # ESLint
```

---

## Auth flow

1. On login/signup success the API returns `{ accessToken, refreshToken }`.
2. Tokens are stored in `localStorage` (access) and `httpOnly` cookie set by the API (refresh).
3. `src/lib/api.ts` attaches the access token to every request and automatically calls `/auth/refresh` on a 401, then retries once.
4. `src/middleware.ts` reads a presence cookie (`rootit_session`) to redirect unauthenticated requests away from dashboard routes. Actual token validation happens server-side on the API — the middleware is a UX shortcut only.

---

## Design system

| Token | Value |
|---|---|
| Dark background | `#0A0A0F` |
| Light background | `#F7F6F3` |
| Accent (violet) | `#6E3BFF` |
| Success | `#22C55E` |
| Warning | `#F59E0B` |
| Error/Critical | `#EF4444` |
| Text primary (dark) | `#F0EFF4` |
| Text secondary | `#6B6B7B` |
| Border (dark) | `#1C1C27` |
| Border (light) | `#E4E3DF` |

- **Fonts:** Geist (sans) for UI, Geist Mono for all errors, code, and the AI question copy box
- **Radius:** 8px max — never more
- **Transitions:** 150ms — nothing decorative
- **Gradients:** logo mark and primary CTAs only
- **Category badge colours:** state/timing = violet, network = blue, auth = warning yellow, server = red, silent failure = grey
- Never use `#000000` or `#FFFFFF`
