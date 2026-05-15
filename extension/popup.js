// Popup script — wires the popup UI to the background service worker via
// chrome.runtime.sendMessage. All state lives in background/storage, popup
// just reads and renders it.
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function send(message) {
    return chrome.runtime.sendMessage(message);
}
function $(id) {
    const el = document.getElementById(id);
    if (!el)
        throw new Error(`Element #${id} not found`);
    return el;
}
function timeAgo(ms) {
    const diff = Date.now() - ms;
    const mins = Math.floor(diff / 60000);
    if (mins < 1)
        return "just now";
    if (mins < 60)
        return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24)
        return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}
function categoryBadgeClass(category) {
    const lower = category.toLowerCase();
    if (lower.includes("auth"))
        return "badge-auth";
    if (lower.includes("server"))
        return "badge-server";
    if (lower.includes("network") || lower.includes("cors"))
        return "badge-network";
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
// ---------------------------------------------------------------------------
// Render functions
// ---------------------------------------------------------------------------
function renderState(state) {
    // Status strip
    const dot = $("statusDot");
    const label = $("statusLabel");
    const toggleBtn = $("toggleCapture");
    if (state.isCapturing) {
        dot.classList.remove("paused");
        label.textContent = "Capturing";
        toggleBtn.textContent = "Pause";
    }
    else {
        dot.classList.add("paused");
        label.textContent = "Paused";
        toggleBtn.textContent = "Resume";
    }
    // Counters
    $("errorsCount").textContent = String(state.consoleErrors.length);
    $("requestsCount").textContent = String(state.networkRequests.length);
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
                .map((r) => `<div class="raw-item">${r.method} ${escHtml(r.url)} → ${r.status ?? "pending"}</div>`)
                .join("")
            : '<div class="raw-item">No requests captured</div>';
    }
}
function escHtml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function showResult(result) {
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
function renderHistory(history) {
    const container = $("historyContent");
    if (history.length === 0) {
        container.innerHTML = '<p class="history-empty">No diagnoses yet.<br/>Run your first one on the Diagnose tab.</p>';
        return;
    }
    const webAppBase = "http://localhost:3000"; // Updated by settings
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
            const url = row.dataset.url;
            if (url)
                chrome.tabs.create({ url });
        });
    });
}
// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
async function init() {
    // Load initial state
    const state = await send({ type: "GET_STATE" });
    renderState(state);
    // Load history
    const history = await send({ type: "GET_HISTORY" });
    renderHistory(history);
    // Load saved settings
    const stored = await chrome.storage.local.get(["apiBase"]);
    const apiUrlInput = $("apiUrlInput");
    apiUrlInput.value = stored.apiBase ?? "http://localhost:8080";
}
// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
    init().catch(console.error);
    // Tabs
    document.querySelectorAll(".tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            const target = tab.dataset.tab;
            document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
            document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
            tab.classList.add("active");
            $(`tab-${target}`).classList.add("active");
            if (target === "history") {
                send({ type: "GET_HISTORY" }).then(renderHistory);
            }
        });
    });
    // Toggle capture
    $("toggleCapture").addEventListener("click", async () => {
        const result = await send({ type: "TOGGLE_CAPTURE" });
        const state = await send({ type: "GET_STATE" });
        renderState({ ...state, isCapturing: result.isCapturing });
    });
    // Counter expand toggles
    $("errorsCounter").addEventListener("click", () => {
        errorsExpanded = !errorsExpanded;
        $("errorsList").classList.toggle("open", errorsExpanded);
        send({ type: "GET_STATE" }).then(renderState);
    });
    $("requestsCounter").addEventListener("click", () => {
        requestsExpanded = !requestsExpanded;
        $("requestsList").classList.toggle("open", requestsExpanded);
        send({ type: "GET_STATE" }).then(renderState);
    });
    // Snippet toggle
    $("snippetToggle").addEventListener("click", () => {
        snippetOpen = !snippetOpen;
        $("snippetField").classList.toggle("open", snippetOpen);
        $("snippetToggle").textContent = snippetOpen
            ? "− Remove code snippet"
            : "+ Add code snippet";
    });
    // Diagnose button
    $("diagnoseBtn").addEventListener("click", async () => {
        const expected = $("expectedInput").value.trim();
        const actual = $("actualInput").value.trim();
        const codeSnippet = $("snippetInput").value.trim();
        const btn = $("diagnoseBtn");
        if (!expected || !actual) {
            // Shake the empty fields visually
            if (!expected)
                $("expectedInput").style.borderColor = "#EF4444";
            if (!actual)
                $("actualInput").style.borderColor = "#EF4444";
            setTimeout(() => {
                $("expectedInput").style.borderColor = "";
                $("actualInput").style.borderColor = "";
            }, 1500);
            return;
        }
        btn.disabled = true;
        btn.textContent = "Diagnosing…";
        try {
            const result = await send({
                type: "DIAGNOSE",
                expected,
                actual,
                ...(codeSnippet ? { codeSnippet } : {}),
            });
            showResult(result);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : "Diagnosis failed";
            btn.textContent = msg;
            setTimeout(() => { btn.textContent = "Diagnose"; }, 2000);
        }
        finally {
            btn.disabled = false;
            if (btn.textContent === "Diagnosing…")
                btn.textContent = "Diagnose";
        }
    });
    // Copy button
    $("copyBtn").addEventListener("click", async () => {
        const text = $("resultQuestion").textContent ?? "";
        await navigator.clipboard.writeText(text);
        $("copyBtn").textContent = "Copied!";
        setTimeout(() => { $("copyBtn").textContent = "Copy"; }, 1500);
    });
    // Settings panel toggle — also toggles active state on the button so the
    // gear icon rotates and turns accent while the panel is open.
    $("settingsToggle").addEventListener("click", () => {
        const isOpen = $("settingsPanel").classList.toggle("open");
        $("settingsToggle").classList.toggle("active", isOpen);
    });
    // Save settings
    $("saveSettings").addEventListener("click", async () => {
        const apiUrl = $("apiUrlInput").value.trim();
        const token = $("tokenInput").value.trim();
        if (apiUrl)
            await send({ type: "SET_API_BASE", url: apiUrl });
        if (token)
            await send({ type: "SET_ACCESS_TOKEN", token });
        $("settingsPanel").classList.remove("open");
    });
});
export {};
