// Popup script — wires the popup UI to the background service worker via
// chrome.runtime.sendMessage. All state lives in background/storage, popup
// just reads and renders it.

import type { CaptureState, StoredDiagnosis } from "./types.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function send<T>(message: Record<string, unknown>): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} not found`);
  return el;
}

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function categoryBadgeClass(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("auth")) return "badge-auth";
  if (lower.includes("server")) return "badge-server";
  if (lower.includes("network") || lower.includes("cors")) return "badge-network";
  if (lower.includes("state") || lower.includes("null") || lower.includes("render") || lower.includes("type"))
    return "badge-state";
  return "badge-default";
}

// ---------------------------------------------------------------------------
// UI state
// ---------------------------------------------------------------------------
let errorsExpanded = false;
let requestsExpanded = false;
let snippetOpen = false;
let webAppBase = "http://localhost:3000"; // populated from storage in init()

// ---------------------------------------------------------------------------
// Render functions
// ---------------------------------------------------------------------------
function renderState(state: CaptureState) {
  // Status strip
  const dot = $("statusDot");
  const label = $("statusLabel");
  const toggleBtn = $("toggleCapture");

  if (state.isCapturing) {
    dot.classList.remove("paused");
    label.textContent = "Capturing";
    toggleBtn.textContent = "Pause";
  } else {
    dot.classList.add("paused");
    label.textContent = "Paused";
    toggleBtn.textContent = "Resume";
  }

  // Counters
  ($("errorsCount") as HTMLElement).textContent = String(state.consoleErrors.length);
  ($("requestsCount") as HTMLElement).textContent = String(state.networkRequests.length);

  // Raw error list
  const errorsList = $("errorsList");
  if (errorsExpanded) {
    errorsList.innerHTML = state.consoleErrors.length
      ? state.consoleErrors
          .slice(-20)
          .map((e) => `<div class="raw-item error">${escHtml(e)}</div>`)
          .join("")
      : '<div class="raw-item">No errors captured</div>';
  }

  // Raw request list
  const requestsList = $("requestsList");
  if (requestsExpanded) {
    requestsList.innerHTML = state.networkRequests.length
      ? state.networkRequests
          .slice(-20)
          .map(
            (r) =>
              `<div class="raw-item">${r.method} ${escHtml(r.url)} → ${r.status ?? "pending"}</div>`
          )
          .join("")
      : '<div class="raw-item">No requests captured</div>';
  }
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showResult(result: {
  category: string;
  whereTo: string;
  suggestedQuestion: string;
  aiUsed: boolean;
}) {
  const card = $("resultCard");
  const badge = $("resultBadge");
  const whereTo = $("resultWhereTo");
  const question = $("resultQuestion");
  const aiLabel = $("aiLabel");

  badge.textContent = result.category;
  badge.className = `badge ${categoryBadgeClass(result.category)}`;
  whereTo.textContent = result.whereTo;
  question.textContent = result.suggestedQuestion;
  aiLabel.style.display = result.aiUsed ? "inline" : "none";

  card.classList.add("visible");
}

function renderHistory(history: StoredDiagnosis[]) {
  const container = $("historyContent");
  if (history.length === 0) {
    container.innerHTML = '<p class="history-empty">No diagnoses yet.<br/>Run your first one on the Diagnose tab.</p>';
    return;
  }

  container.innerHTML = history
    .map((d) => {
      const detailUrl = d.id
        ? `${webAppBase}/diagnosis/${d.id}`
        : null;
      return `
      <div class="history-item" ${detailUrl ? `data-url="${escHtml(detailUrl)}"` : ""}>
        <span class="badge ${categoryBadgeClass(d.category)}">${escHtml(d.category)}</span>
        <span class="history-summary">${escHtml(d.whereTo)}</span>
        <span class="history-time">${timeAgo(d.createdAt)}</span>
      </div>`;
    })
    .join("");

  // Open web app on row click
  container.querySelectorAll(".history-item[data-url]").forEach((row) => {
    row.addEventListener("click", () => {
      const url = (row as HTMLElement).dataset.url;
      if (url) chrome.tabs.create({ url });
    });
  });
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
async function init() {
  // Load initial state
  const state = await send<CaptureState>({ type: "GET_STATE" });
  renderState(state);

  // Load history
  const history = await send<StoredDiagnosis[]>({ type: "GET_HISTORY" });
  renderHistory(history);

  // Load saved settings
  const stored = await chrome.storage.local.get(["apiBase", "webAppBase"]);
  const apiUrlInput = $("apiUrlInput") as HTMLInputElement;
  apiUrlInput.value = (stored.apiBase as string) ?? "http://localhost:8080";
  webAppBase = (stored.webAppBase as string) ?? "http://localhost:3000";
  const webAppUrlInput = $("webAppUrlInput") as HTMLInputElement;
  webAppUrlInput.value = webAppBase;
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  init().catch(console.error);

  // Tabs
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = (tab as HTMLElement).dataset.tab!;
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      $(`tab-${target}`).classList.add("active");

      if (target === "history") {
        send<StoredDiagnosis[]>({ type: "GET_HISTORY" }).then(renderHistory);
      }
    });
  });

  // Clear captured data
  $("clearCapture").addEventListener("click", async () => {
    await send({ type: "CLEAR_STATE" });
    const state = await send<CaptureState>({ type: "GET_STATE" });
    renderState(state);
    ($("clearCapture") as HTMLButtonElement).textContent = "Cleared!";
    setTimeout(() => { ($("clearCapture") as HTMLButtonElement).textContent = "Clear"; }, 1200);
  });

  // Toggle capture
  $("toggleCapture").addEventListener("click", async () => {
    const result = await send<{ isCapturing: boolean }>({ type: "TOGGLE_CAPTURE" });
    const state = await send<CaptureState>({ type: "GET_STATE" });
    renderState({ ...state, isCapturing: result.isCapturing });
  });

  // Counter expand toggles
  $("errorsCounter").addEventListener("click", () => {
    errorsExpanded = !errorsExpanded;
    $("errorsList").classList.toggle("open", errorsExpanded);
    send<CaptureState>({ type: "GET_STATE" }).then(renderState);
  });

  $("requestsCounter").addEventListener("click", () => {
    requestsExpanded = !requestsExpanded;
    $("requestsList").classList.toggle("open", requestsExpanded);
    send<CaptureState>({ type: "GET_STATE" }).then(renderState);
  });

  // Snippet toggle
  $("snippetToggle").addEventListener("click", () => {
    snippetOpen = !snippetOpen;
    $("snippetField").classList.toggle("open", snippetOpen);
    ($("snippetToggle") as HTMLButtonElement).textContent = snippetOpen
      ? "− Remove code snippet"
      : "+ Add code snippet";
  });

  // Diagnose button
  $("diagnoseBtn").addEventListener("click", async () => {
    const expected = ($("expectedInput") as HTMLTextAreaElement).value.trim();
    const actual = ($("actualInput") as HTMLTextAreaElement).value.trim();
    const codeSnippet = ($("snippetInput") as HTMLTextAreaElement).value.trim();
    const btn = $("diagnoseBtn") as HTMLButtonElement;

    if (!expected || !actual) {
      // Shake the empty fields visually
      if (!expected) $("expectedInput").style.borderColor = "#EF4444";
      if (!actual) $("actualInput").style.borderColor = "#EF4444";
      setTimeout(() => {
        $("expectedInput").style.borderColor = "";
        $("actualInput").style.borderColor = "";
      }, 1500);
      return;
    }

    btn.disabled = true;
    btn.textContent = "Diagnosing…";

    try {
      const result = await send<{
        category: string;
        whereTo: string;
        suggestedQuestion: string;
        aiUsed: boolean;
      }>({
        type: "DIAGNOSE",
        expected,
        actual,
        ...(codeSnippet ? { codeSnippet } : {}),
      });
      showResult(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Diagnosis failed";
      btn.textContent = msg;
      setTimeout(() => { btn.textContent = "Diagnose"; }, 2000);
    } finally {
      btn.disabled = false;
      if (btn.textContent === "Diagnosing…") btn.textContent = "Diagnose";
    }
  });

  // Copy button
  $("copyBtn").addEventListener("click", async () => {
    const text = $("resultQuestion").textContent ?? "";
    await navigator.clipboard.writeText(text);
    ($("copyBtn") as HTMLButtonElement).textContent = "Copied!";
    setTimeout(() => { ($("copyBtn") as HTMLButtonElement).textContent = "Copy"; }, 1500);
  });

  // Settings panel toggle — also toggles active state on the button so the
  // gear icon rotates and turns accent while the panel is open.
  $("settingsToggle").addEventListener("click", () => {
    const isOpen = $("settingsPanel").classList.toggle("open");
    $("settingsToggle").classList.toggle("active", isOpen);
  });

  // Save settings
  $("saveSettings").addEventListener("click", async () => {
    const apiUrl = ($("apiUrlInput") as HTMLInputElement).value.trim();
    const webUrl = ($("webAppUrlInput") as HTMLInputElement).value.trim();
    const token = ($("tokenInput") as HTMLInputElement).value.trim();
    if (apiUrl) await send({ type: "SET_API_BASE", url: apiUrl });
    if (webUrl) {
      webAppBase = webUrl;
      await chrome.storage.local.set({ webAppBase: webUrl });
    }
    if (token) await send({ type: "SET_ACCESS_TOKEN", token });
    $("settingsPanel").classList.remove("open");
    $("settingsToggle").classList.remove("active");
  });
});
