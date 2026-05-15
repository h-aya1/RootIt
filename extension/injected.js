"use strict";
// This script runs in the PAGE world (not the extension world).
// It patches console.error and window.onerror so we can capture all errors
// thrown by the page's own JavaScript.
//
// Communication back to content.ts is via window.postMessage because
// chrome.runtime is not available in the page world.
//
// NOTE: This file is compiled to injected.js and loaded as a web_accessible_resource.
(function () {
    function relay(errorMessage) {
        window.postMessage({ source: "rootit-injected", error: errorMessage }, "*");
    }
    // Patch console.error
    const originalError = console.error.bind(console);
    console.error = function (...args) {
        const message = args
            .map((a) => (a instanceof Error ? a.message : String(a)))
            .join(" ");
        relay(message);
        originalError(...args);
    };
    // Catch uncaught exceptions
    window.addEventListener("error", (event) => {
        relay(event.message || String(event.error));
    });
    // Catch unhandled promise rejections
    window.addEventListener("unhandledrejection", (event) => {
        const reason = event.reason;
        const message = reason instanceof Error
            ? reason.message
            : typeof reason === "string"
                ? reason
                : JSON.stringify(reason);
        relay(`Unhandled rejection: ${message}`);
    });
})();
