import type { NetworkRequestRecord } from "../db/schema.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type DiagnosisResult = {
  matched: boolean;
  confidence: "high" | "medium" | "low";
  category: string;
  whereTo: string;
  suggestedQuestion: string;
  ruleMatched?: string;
};

type Rule = {
  name: string;
  // Returns a result if the rule matches, null otherwise.
  check: (
    consoleErrors: string[],
    networkRequests: NetworkRequestRecord[],
    expected: string,
    actual: string,
    codeSnippet: string | undefined
  ) => DiagnosisResult | null;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const errorsContain = (errors: string[], substring: string) =>
  errors.some((e) => e.toLowerCase().includes(substring.toLowerCase()));

const textContains = (text: string, substring: string) =>
  text.toLowerCase().includes(substring.toLowerCase());

const requestsByUrl = (requests: NetworkRequestRecord[]) => {
  const map = new Map<string, NetworkRequestRecord[]>();
  for (const r of requests) {
    const existing = map.get(r.url) ?? [];
    existing.push(r);
    map.set(r.url, existing);
  }
  return map;
};

// ---------------------------------------------------------------------------
// Rules — evaluated in priority order, first match wins.
// Structured this way (array of objects) so the rule name is always available
// for logging and for the AI fallback to know what was already tried.
// ---------------------------------------------------------------------------
const RULES: Rule[] = [
  // --- Console error rules ------------------------------------------------

  {
    name: "cannot-read-undefined",
    check: (errors) => {
      if (!errorsContain(errors, "Cannot read properties of undefined")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "State/Timing Issue",
        whereTo:
          "Find where this value is supposed to come from and trace back to where it's first assigned. Check if async data has loaded before this code runs.",
        suggestedQuestion:
          "I'm getting 'Cannot read properties of undefined'. The value is undefined at the time this code runs. Can you help me find where [VALUE] should be set, and add a guard so this only runs after it exists?",
        ruleMatched: "cannot-read-undefined",
      };
    },
  },

  {
    name: "cannot-read-null",
    check: (errors) => {
      if (!errorsContain(errors, "Cannot read properties of null")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Null Reference",
        whereTo:
          "Add a null check immediately before the line that throws. Find what is responsible for populating this value.",
        suggestedQuestion:
          "I'm getting 'Cannot read properties of null'. Something I expected to exist is null. Can you help me add a proper null check and explain where this value should be coming from?",
        ruleMatched: "cannot-read-null",
      };
    },
  },

  {
    name: "cors-error",
    check: (errors) => {
      if (!errorsContain(errors, "cors")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Backend Configuration",
        whereTo:
          "Your server's CORS configuration, not your frontend code. Check which origins your server allows and whether preflight OPTIONS requests are handled.",
        suggestedQuestion:
          "I'm getting a CORS error. My frontend is at [ORIGIN] and my backend is at [BACKEND_URL]. Can you show me exactly what CORS headers the server needs to return, including for OPTIONS preflight requests?",
        ruleMatched: "cors-error",
      };
    },
  },

  {
    name: "not-a-function",
    check: (errors) => {
      if (!errorsContain(errors, "is not a function")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Type Mismatch",
        whereTo:
          "The variable you're calling as a function. Log its value right before the call — it's probably undefined, null, or a plain object.",
        suggestedQuestion:
          "I'm getting 'X is not a function'. I'm calling [THING] as a function but it's not one. Can you help me find what [THING] actually is at runtime and what I should be doing instead?",
        ruleMatched: "not-a-function",
      };
    },
  },

  {
    name: "max-update-depth",
    check: (errors) => {
      if (!errorsContain(errors, "Maximum update depth exceeded")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Infinite Re-render",
        whereTo:
          "A useEffect or setState call that is triggering itself. Check dependency arrays — you probably have an object or function that gets re-created on every render inside the array.",
        suggestedQuestion:
          "I'm getting 'Maximum update depth exceeded'. One of my useEffects or state updates is causing an infinite loop. Can you review this component and identify which dependency or state update is the culprit?",
        ruleMatched: "max-update-depth",
      };
    },
  },

  {
    name: "syntax-error-json",
    check: (errors, requests) => {
      const hasSyntaxError = errorsContain(errors, "SyntaxError");
      const hasFetchContext =
        requests.some((r) => r.status !== null) ||
        errorsContain(errors, "JSON") ||
        errorsContain(errors, "fetch");
      if (!(hasSyntaxError && hasFetchContext)) return null;
      return {
        matched: true,
        confidence: "medium",
        category: "JSON Parse Failure",
        whereTo:
          "Add a console.log of the raw response text before calling .json() or JSON.parse(). You're likely getting an HTML error page or an empty response.",
        suggestedQuestion:
          "I'm getting a SyntaxError when parsing a fetch response. Can you help me add error handling that logs the raw response before parsing, and handle the case where the response isn't JSON?",
        ruleMatched: "syntax-error-json",
      };
    },
  },

  {
    name: "failed-to-fetch",
    check: (errors) => {
      if (!errorsContain(errors, "Failed to fetch")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Network/CORS Issue",
        whereTo:
          "The request never left the browser. Check: (1) Is the server running? (2) Is the URL correct including port? (3) Are CORS headers present on the server?",
        suggestedQuestion:
          "I'm getting 'Failed to fetch'. The request isn't leaving the browser at all. My fetch URL is [URL]. Can you help me diagnose whether this is a server not running, wrong URL, or CORS issue?",
        ruleMatched: "failed-to-fetch",
      };
    },
  },

  {
    name: "connection-refused",
    check: (errors) => {
      if (!errorsContain(errors, "ERR_CONNECTION_REFUSED")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Server Not Running",
        whereTo:
          "Start your backend server before debugging anything else. Check the port your server runs on vs. the port your frontend is trying to connect to.",
        suggestedQuestion:
          "I'm getting ERR_CONNECTION_REFUSED. My frontend is calling [URL]. Can you confirm what port my server should be running on and how to verify it's actually listening?",
        ruleMatched: "connection-refused",
      };
    },
  },

  // --- Network pattern rules ----------------------------------------------

  {
    name: "repeated-failed-requests",
    check: (_errors, requests) => {
      const byUrl = requestsByUrl(requests);
      const windowMs = 30_000;
      const now = Date.now();

      for (const [url, reqs] of byUrl) {
        const recent = reqs.filter(
          (r) => r.timestamp > now - windowMs && r.status !== null && r.status >= 400
        );
        if (recent.length >= 3) {
          return {
            matched: true,
            confidence: "high",
            category: "Repeated Failed Request",
            whereTo: `The endpoint ${url} is failing repeatedly. Check the server logs for that route specifically.`,
            suggestedQuestion: `The endpoint ${url} is returning errors ${recent.length} times in 30 seconds. Can you help me read the server error for this route and find the root cause?`,
            ruleMatched: "repeated-failed-requests",
          };
        }
      }
      return null;
    },
  },

  {
    name: "dependency-loop",
    check: (_errors, requests) => {
      const byUrl = requestsByUrl(requests);
      const windowMs = 30_000;
      const now = Date.now();

      for (const [url, reqs] of byUrl) {
        const recent = reqs.filter((r) => r.timestamp > now - windowMs);
        if (recent.length >= 10) {
          return {
            matched: true,
            confidence: "high",
            category: "Dependency Loop",
            whereTo: `Something is triggering requests to ${url} in a loop. Check useEffect dependency arrays and event listeners that fire this request.`,
            suggestedQuestion: `My app is making 10+ requests to ${url} in under 30 seconds. Can you help me find what's triggering this loop — likely a useEffect with incorrect dependencies or an event listener that's being added multiple times?`,
            ruleMatched: "dependency-loop",
          };
        }
      }
      return null;
    },
  },

  {
    name: "hanging-request",
    check: (_errors, requests) => {
      const hanging = requests.find(
        (r) => r.duration !== null && r.duration > 30_000
      );
      if (!hanging) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Hanging Request",
        whereTo: `The request to ${hanging.url} took over 30 seconds. Check for: missing await, an unresolved promise in your handler, or a database query that never returns.`,
        suggestedQuestion: `A request to ${hanging.url} is hanging for 30+ seconds. Can you help me find whether the issue is a missing await, an infinite loop in my backend handler, or a database query that's blocking?`,
        ruleMatched: "hanging-request",
      };
    },
  },

  {
    name: "server-500",
    check: (_errors, requests) => {
      const failing = requests.find((r) => r.status === 500);
      if (!failing) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Server Error",
        whereTo:
          "Your backend crashed processing this request. Don't debug your frontend — check your server logs for the stack trace.",
        suggestedQuestion: `I'm getting a 500 error from ${failing.url}. Can you help me read the server stack trace and find what's throwing in my backend handler?`,
        ruleMatched: "server-500",
      };
    },
  },

  {
    name: "auth-error",
    check: (_errors, requests) => {
      const failing = requests.find(
        (r) => r.status === 401 || r.status === 403
      );
      if (!failing) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Auth Issue",
        whereTo:
          "Check the Authorization header being sent with this request. Verify the token is present, not expired, and that the server-side middleware is reading it correctly.",
        suggestedQuestion: `I'm getting a ${failing.status} from ${failing.url}. Can you help me verify my auth token is being sent correctly and that my server middleware is validating it properly?`,
        ruleMatched: "auth-error",
      };
    },
  },

  {
    name: "missing-endpoint-404",
    check: (_errors, requests) => {
      const failing = requests.find((r) => r.status === 404);
      if (!failing) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Missing Endpoint",
        whereTo:
          "The route doesn't exist or the URL is wrong. Compare the URL being fetched against your route definitions exactly — check base URL, path, and any trailing slashes.",
        suggestedQuestion: `I'm getting a 404 from ${failing.url}. Can you compare this URL against my route definitions and tell me if the path is wrong or the route isn't registered?`,
        ruleMatched: "missing-endpoint-404",
      };
    },
  },

  // --- TypeScript compiler error rules ------------------------------------

  {
    name: "ts-type-mismatch",
    check: (errors) => {
      if (!errorsContain(errors, "is not assignable to type")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "TypeScript Type Mismatch",
        whereTo:
          "Read the full TS error — it tells you exactly which property is wrong and what types are incompatible. The fix is almost always to correct the type annotation or add a type assertion where the data is created, not where it's used.",
        suggestedQuestion:
          "I'm getting a TypeScript error: 'X is not assignable to type Y'. Can you read this type error and tell me where I should fix the type — at the source or at the call site — and why?",
        ruleMatched: "ts-type-mismatch",
      };
    },
  },

  {
    name: "ts-property-missing",
    check: (errors) => {
      if (!errorsContain(errors, "does not exist on type")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "TypeScript Missing Property",
        whereTo:
          "The type you declared doesn't include this property. Either the type definition is wrong (missing the field) or you're accessing the wrong object. Check the interface/type first.",
        suggestedQuestion:
          "I'm getting 'Property X does not exist on type Y'. Can you help me find where this type is defined and either add the missing property or fix what I'm accessing?",
        ruleMatched: "ts-property-missing",
      };
    },
  },

  {
    name: "ts-possibly-undefined",
    check: (errors) => {
      const hasPossiblyUndefined = errorsContain(errors, "possibly 'undefined'") || errorsContain(errors, "possibly 'null'");
      const hasTsPattern = errorsContain(errors, "Object is possibly");
      if (!(hasPossiblyUndefined || hasTsPattern)) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Possibly Undefined (TypeScript)",
        whereTo:
          "TypeScript knows this value might not exist. Add a null check, use optional chaining (?.), or provide a default value with ??. The error tells you exactly which variable needs guarding.",
        suggestedQuestion:
          "TypeScript says this value is possibly undefined. Can you help me add the right guard — optional chaining, a null check, or a non-null assertion — and explain which is appropriate here?",
        ruleMatched: "ts-possibly-undefined",
      };
    },
  },

  // --- React-specific rules -----------------------------------------------

  {
    name: "react-hooks-order",
    check: (errors) => {
      if (!errorsContain(errors, "rendered more hooks than during the previous render")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "React Hooks Violation",
        whereTo:
          "A hook is being called conditionally or inside a loop. Hooks must always be called in the same order on every render. Find the hook that's inside an if-statement, early return, or loop and move it to the top level.",
        suggestedQuestion:
          "React says I rendered more hooks than during the previous render. Can you find which hook in this component is being called conditionally and show me how to restructure it to follow the Rules of Hooks?",
        ruleMatched: "react-hooks-order",
      };
    },
  },

  {
    name: "react-missing-key",
    check: (errors) => {
      if (!errorsContain(errors, "Each child in a list should have a unique") && !errorsContain(errors, "missing key")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Missing React Key",
        whereTo:
          "Every element in a .map() call needs a unique `key` prop. Use a stable, unique identifier from your data (like an ID), not the array index — index keys cause bugs when the list reorders.",
        suggestedQuestion:
          "React is warning about missing keys in a list. Can you help me add proper key props to my .map() and explain why using the array index as a key causes problems?",
        ruleMatched: "react-missing-key",
      };
    },
  },

  {
    name: "react-hydration-mismatch",
    check: (errors) => {
      const isHydration =
        errorsContain(errors, "Hydration failed") ||
        errorsContain(errors, "hydration") ||
        errorsContain(errors, "Text content does not match server-rendered HTML") ||
        errorsContain(errors, "did not match");
      if (!isHydration) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Hydration Mismatch",
        whereTo:
          "The HTML the server rendered doesn't match what React renders on the client. Common causes: using Date.now(), Math.random(), or reading localStorage/window during render. Wrap client-only code in useEffect or a 'use client' component.",
        suggestedQuestion:
          "I'm getting a React hydration mismatch. Can you identify which part of this component generates different output on server vs client, and show me how to fix it with useEffect or conditional rendering?",
        ruleMatched: "react-hydration-mismatch",
      };
    },
  },

  // --- Build / environment rules ------------------------------------------

  {
    name: "module-not-found",
    check: (errors) => {
      const isModuleError =
        errorsContain(errors, "Cannot find module") ||
        errorsContain(errors, "Module not found");
      if (!isModuleError) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Missing Module",
        whereTo:
          "Either the package isn't installed, the import path is wrong, or there's a typo. Run `npm install` first, then double-check the exact module name and path in the error message.",
        suggestedQuestion:
          "I'm getting 'Cannot find module X'. Can you check if this is an npm install issue, a wrong import path, or a missing type definition, and show me the exact fix?",
        ruleMatched: "module-not-found",
      };
    },
  },

  {
    name: "port-in-use",
    check: (errors) => {
      if (!errorsContain(errors, "EADDRINUSE")) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Port Already in Use",
        whereTo:
          "Another process is already listening on this port. Run `lsof -i :[PORT]` (macOS/Linux) or `netstat -ano | findstr :[PORT]` (Windows) to find and kill the process, or change the port your server listens on.",
        suggestedQuestion:
          "I'm getting EADDRINUSE — a port is already in use. Can you show me the command to find which process is using this port and either kill it or switch my server to a different port?",
        ruleMatched: "port-in-use",
      };
    },
  },

  // --- User-reported pattern rules ----------------------------------------

  {
    name: "worked-before",
    check: (_errors, _requests, _expected, actual) => {
      if (
        !textContains(actual, "it worked before") &&
        !textContains(actual, "used to work") &&
        !textContains(actual, "was working")
      )
        return null;
      // This is a modifier, not a standalone category — prepend to base diagnosis
      // but return medium confidence to trigger the AI layer for full context.
      return {
        matched: true,
        confidence: "medium",
        category: "Regression",
        whereTo:
          "Something changed recently. Run git diff HEAD~5 and review recent commits before anything else.",
        suggestedQuestion:
          "This was working before and stopped. Can you help me use git diff to find what changed recently and identify which change broke it?",
        ruleMatched: "worked-before",
      };
    },
  },

  {
    name: "works-locally-not-prod",
    check: (_errors, _requests, _expected, actual) => {
      const mentionsLocal = textContains(actual, "works locally") || textContains(actual, "works on my machine");
      const mentionsProd =
        textContains(actual, "production") ||
        textContains(actual, "not in prod") ||
        textContains(actual, "deployed");
      if (!(mentionsLocal && mentionsProd)) return null;
      return {
        matched: true,
        confidence: "high",
        category: "Environment Issue",
        whereTo:
          "Your environment variables. Something your local .env has is missing or different in production. Compare them carefully.",
        suggestedQuestion:
          "This works locally but not in production. Can you help me compare my local .env against my production environment variables and identify what's missing or different?",
        ruleMatched: "works-locally-not-prod",
      };
    },
  },

  {
    name: "browser-compat",
    check: (_errors, _requests, _expected, actual) => {
      const hasBrowserMention =
        textContains(actual, "works in") &&
        (textContains(actual, "chrome") ||
          textContains(actual, "firefox") ||
          textContains(actual, "safari") ||
          textContains(actual, "edge"));
      if (!hasBrowserMention) return null;
      return {
        matched: true,
        confidence: "medium",
        category: "Browser Compatibility",
        whereTo:
          "Open DevTools in the failing browser specifically. Check for unsupported APIs, different default behaviors, or extension conflicts.",
        suggestedQuestion:
          "This works in one browser but not another. Can you help me identify which browser API or CSS feature I'm using that might not be supported, and suggest a compatible alternative?",
        ruleMatched: "browser-compat",
      };
    },
  },

  {
    name: "silent-failure",
    check: (errors, _requests, _expected, actual) => {
      if (errors.length > 0) return null;
      const mentionsNoError =
        textContains(actual, "no error") ||
        textContains(actual, "nothing happens") ||
        textContains(actual, "doesn't work") ||
        textContains(actual, "doesn't show") ||
        textContains(actual, "not working");
      if (!mentionsNoError) return null;
      return {
        matched: true,
        confidence: "medium",
        category: "Silent Failure",
        whereTo:
          "No visible errors means the problem is in your data or logic, not a crash. Add console.logs on your data right before you use it — the value is probably not what you think it is.",
        suggestedQuestion:
          "My code isn't working but there are no errors in the console. Can you help me add strategic console.logs to trace where the data or logic diverges from what I expect?",
        ruleMatched: "silent-failure",
      };
    },
  },
];

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------
export function diagnose(
  consoleErrors: string[],
  networkRequests: NetworkRequestRecord[],
  expected: string,
  actual: string,
  codeSnippet?: string
): DiagnosisResult {
  for (const rule of RULES) {
    const result = rule.check(
      consoleErrors,
      networkRequests,
      expected,
      actual,
      codeSnippet
    );
    if (result) return result;
  }

  // No rule matched — signal to the caller to escalate to the AI layer.
  return {
    matched: false,
    confidence: "low",
    category: "Unknown",
    whereTo: "Could not identify a pattern. Escalating to AI analysis.",
    suggestedQuestion: "",
    ruleMatched: undefined,
  };
}

export const RULE_NAMES = RULES.map((r) => r.name);
