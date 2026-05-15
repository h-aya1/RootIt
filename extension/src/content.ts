// Content script — injected into every page at document_start.
// Intercepts console.error calls and forwards them to the background worker.
//
// We override console.error here (in the content script's world) because
// content scripts can't directly intercept the page's console — they run in
// an isolated world. To catch errors from the page itself we inject a script
// into the page world via chrome.scripting or a <script> tag.
//
// Strategy: inject a tiny script into the page world that patches console.error
// and window.onerror, then messages back to us via window.postMessage.
// The content script listens for those messages and relays to background.

// Expose this extension's ID as a data attribute so the web app can call
// chrome.runtime.sendMessage(id, ...) to auto-sync the access token on login.
document.documentElement.dataset.rootitExtensionId = chrome.runtime.id;

(function injectPageScript() {
  const script = document.createElement("script");
  // The injected script is in the extension package, declared as web_accessible_resource
  script.src = chrome.runtime.getURL("injected.js");
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
})();

// Listen for error messages from the injected page-world script
window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (
    !event.data ||
    typeof event.data !== "object" ||
    event.data.source !== "rootit-injected"
  )
    return;

  const errorText = event.data.error as string;
  if (!errorText) return;

  // Fire and forget — we don't need the ack in the content script
  chrome.runtime.sendMessage({ type: "CONSOLE_ERROR", error: errorText });
});
