# RootIt — Chrome Extension

Manifest V3 Chrome extension. Passively captures console errors and network requests on every tab, then sends them to the backend for diagnosis when you ask.

---

## Files

```
manifest.json         — MV3 manifest, permissions, entry points
background.js         — Service worker (compiled from src/background.ts)
content.js            — Content script injected into every page (compiled from src/content.ts)
injected.js           — Runs in page world, patches console.error / window.onerror (compiled from src/injected.ts)
popup.html            — Extension popup markup
popup.js              — Popup logic — Diagnose tab, History tab, Settings panel (compiled from src/popup.ts)
src/
  types.ts            — Shared TypeScript types for message passing and storage
  background.ts       — TypeScript source for the service worker
  content.ts          — TypeScript source for the content script
  injected.ts         — TypeScript source for the page-world injected script
  popup.ts            — TypeScript source for the popup
icons/
  icon16.png
  icon48.png
  icon128.png
```

The compiled `.js` files at the root are what Chrome actually runs. The `src/` folder is the TypeScript source. The tsconfig is configured to compile `src/*.ts` → root-level `.js` files so Chrome can load the folder directly as an unpacked extension.

---

## Architecture

### Why three scripts?

Chrome MV3 has a strict separation between execution contexts:

| File | Context | Purpose |
|---|---|---|
| `content.js` | Isolated content script | Can access the DOM and `chrome.*` APIs but runs in an isolated JS world. Injects `injected.js` into the page world. |
| `injected.js` | Page world | Runs in the same JavaScript context as the page. This is the only way to patch `console.error` and `window.onerror` before any page code runs. Sends captured errors back to `content.js` via `window.postMessage`. |
| `background.js` | Service worker | Persistent (within MV3 lifetime) background context. Owns `chrome.storage.local`, runs `chrome.webRequest` listeners, receives messages from content scripts, talks to the backend. |

### Data captured

**Console errors** — `injected.js` patches `console.error`, `window.onerror`, and `window.onunhandledrejection`. Each captured message is relayed to `background.js` via `content.js`. Last **50** stored in `chrome.storage.local` (rolling window).

**Network requests** — `background.js` listens on `chrome.webRequest.onBeforeRequest`, `onCompleted`, and `onErrorOccurred`. Records method, URL, status code, and duration. Last **100** stored in `chrome.storage.local` (rolling window).

### Storage schema

```ts
// chrome.storage.local keys
{
  consoleErrors: ConsoleError[]        // max 50, oldest dropped
  networkRequests: NetworkRequest[]    // max 100, oldest dropped
  diagnoses: DiagnosisSummary[]        // last 10 shown in History tab
  authToken: string | null             // JWT access token for backend sync
  aiProvider: 'groq' | 'openai' | 'anthropic' | null
  apiKey: string | null
}
```

---

## Popup UI

### Diagnose tab

- **Live capture strip** — green dot "Capturing" / red dot "Paused" with toggle
- **Error counter** — number of captured console errors, click to expand raw list
- **Request counter** — number of captured network requests, click to expand
- **"What did you expect?"** — required text input
- **"What actually happened?"** — required text input
- **"Add code snippet"** — collapsed by default, expands an optional textarea
- **Diagnose button** — full width violet, posts to `/diagnosis` on the backend
- **Result card** — slides up on response, shows category badge, where to look, and a one-click copy button for the AI question

### History tab

- Last 10 diagnoses as compact rows
- Each row: category badge, one-line summary, time ago
- Clicking any row opens the web app diagnosis detail page in a new tab

### Settings panel

- Accessible via gear icon
- AI provider selector (Groq / OpenAI / Anthropic)
- API key input
- Login / logout state

---

## Detected patterns

Beyond raw data forwarding, the background script flags two patterns before the backend even runs:

- **Repeated failures** — same endpoint failing 3+ times is highlighted in the request list
- **Hanging requests** — any request pending 30+ seconds is marked as hanging

---

## Loading unpacked (development)

1. Run `npx tsc` in this folder to compile TypeScript sources to JS (or just use the pre-compiled files).
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select this folder.
5. The extension ID shown on the extensions page goes into `backend/.env` as `EXTENSION_ID`.

Reload the extension after any change to a `.js` file. The popup reloads automatically on each open so popup changes take effect immediately without a full reload.

---

## Permissions

| Permission | Why |
|---|---|
| `storage` | `chrome.storage.local` for errors, requests, tokens |
| `webRequest` | Capture network requests across all tabs |
| `activeTab` | Read the current tab URL for context |
| `scripting` | Inject `injected.js` into the page world |
| `<all_urls>` | Network capture must work on any domain the developer is debugging |

---

## Auth and backend sync

When a user logs in via the web app or the Settings panel in the popup, the JWT access token is stored in `chrome.storage.local`. Every diagnosis POST includes this token in the `Authorization` header so results sync automatically to the web app history. If the token is absent, diagnosis still works — results just aren't saved to the account.
