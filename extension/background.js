// Background service worker — Manifest V3.
// Responsibilities:
//   1. Capture network requests via chrome.webRequest
//   2. Relay console errors posted from content.ts
//   3. Handle messages from popup (get state, toggle capture, run diagnosis)
//
// Why a service worker and not a background page: MV3 requires it.
// Service workers can be terminated by Chrome at any time — we persist all
// state to chrome.storage.local immediately so nothing is lost on termination.
import { MAX_ERRORS, MAX_REQUESTS } from "./types.js";
const API_BASE = "http://localhost:8080"; // Overridden by stored setting at runtime
// ---------------------------------------------------------------------------
// State helpers — always read from storage, never keep in-memory state that
// could be lost when the service worker sleeps.
// ---------------------------------------------------------------------------
async function getState() {
    const result = await chrome.storage.local.get(["captureState"]);
    return (result.captureState ?? {
        consoleErrors: [],
        networkRequests: [],
        isCapturing: true,
    });
}
async function setState(state) {
    await chrome.storage.local.set({ captureState: state });
}
// Rolling window push — drops oldest entry when at cap
function pushError(errors, newError) {
    const next = [...errors, newError];
    return next.length > MAX_ERRORS ? next.slice(next.length - MAX_ERRORS) : next;
}
function pushRequest(requests, newReq) {
    const next = [...requests, newReq];
    return next.length > MAX_REQUESTS ? next.slice(next.length - MAX_REQUESTS) : next;
}
// ---------------------------------------------------------------------------
// Network request capture via webRequest API
// We track request start times in a Map so we can compute duration.
// The Map lives in memory — if the worker sleeps, pending timings are lost,
// but completed requests are already written to storage.
// ---------------------------------------------------------------------------
const pendingRequests = new Map(); // requestId → startTime ms
chrome.webRequest.onBeforeRequest.addListener((details) => {
    pendingRequests.set(details.requestId, Date.now());
}, { urls: ["<all_urls>"] });
chrome.webRequest.onCompleted.addListener(async (details) => {
    const state = await getState();
    if (!state.isCapturing)
        return;
    const startTime = pendingRequests.get(details.requestId);
    pendingRequests.delete(details.requestId);
    const req = {
        method: details.method,
        url: details.url,
        status: details.statusCode,
        duration: startTime ? Date.now() - startTime : null,
        timestamp: Date.now(),
    };
    state.networkRequests = pushRequest(state.networkRequests, req);
    await setState(state);
}, { urls: ["<all_urls>"] }, ["responseHeaders"]);
chrome.webRequest.onErrorOccurred.addListener(async (details) => {
    const state = await getState();
    if (!state.isCapturing)
        return;
    const startTime = pendingRequests.get(details.requestId);
    pendingRequests.delete(details.requestId);
    const req = {
        method: details.method,
        url: details.url,
        status: null,
        duration: startTime ? Date.now() - startTime : null,
        timestamp: Date.now(),
    };
    state.networkRequests = pushRequest(state.networkRequests, req);
    await setState(state);
}, { urls: ["<all_urls>"] });
// ---------------------------------------------------------------------------
// Message handling — from content script and popup
// ---------------------------------------------------------------------------
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    // We need to return true to keep the message channel open for async handlers
    handleMessage(message)
        .then(sendResponse)
        .catch((err) => {
        const msg = err instanceof Error ? err.message : "Unknown error";
        sendResponse({ error: msg });
    });
    return true;
});
async function handleMessage(message) {
    const type = message.type;
    switch (type) {
        case "CONSOLE_ERROR": {
            const state = await getState();
            if (!state.isCapturing)
                return { ok: true };
            state.consoleErrors = pushError(state.consoleErrors, message.error);
            await setState(state);
            return { ok: true };
        }
        case "GET_STATE": {
            return getState();
        }
        case "TOGGLE_CAPTURE": {
            const state = await getState();
            state.isCapturing = !state.isCapturing;
            await setState(state);
            return { isCapturing: state.isCapturing };
        }
        case "CLEAR_STATE": {
            await setState({
                consoleErrors: [],
                networkRequests: [],
                isCapturing: true,
            });
            return { ok: true };
        }
        case "DIAGNOSE": {
            const { expected, actual, codeSnippet } = message;
            const state = await getState();
            const apiBase = await getApiBase();
            const accessToken = await getAccessToken();
            const body = {
                consoleErrors: state.consoleErrors,
                networkRequests: state.networkRequests,
                expected,
                actual,
                ...(codeSnippet ? { codeSnippet } : {}),
            };
            const res = await fetch(`${apiBase}/diagnosis`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                },
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const err = (await res.json());
                throw new Error(err.error ?? `HTTP ${res.status}`);
            }
            const result = await res.json();
            // Save to local history
            await saveToHistory({
                ...result,
                expected,
                actual,
                codeSnippet,
                createdAt: Date.now(),
            });
            return result;
        }
        case "GET_HISTORY": {
            const result = await chrome.storage.local.get(["diagnosisHistory"]);
            return result.diagnosisHistory ?? [];
        }
        case "SET_API_BASE": {
            await chrome.storage.local.set({ apiBase: message.url });
            return { ok: true };
        }
        case "SET_ACCESS_TOKEN": {
            await chrome.storage.local.set({ accessToken: message.token });
            return { ok: true };
        }
        default:
            return { error: `Unknown message type: ${type}` };
    }
}
async function saveToHistory(diagnosis) {
    const result = await chrome.storage.local.get(["diagnosisHistory"]);
    const history = result.diagnosisHistory ?? [];
    // Keep last 10 in extension — full history is in the web app
    const updated = [diagnosis, ...history].slice(0, 10);
    await chrome.storage.local.set({ diagnosisHistory: updated });
}
async function getApiBase() {
    const result = await chrome.storage.local.get(["apiBase"]);
    return result.apiBase ?? API_BASE;
}
async function getAccessToken() {
    const result = await chrome.storage.local.get(["accessToken"]);
    return result.accessToken ?? null;
}
