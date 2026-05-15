import type { NetworkRequestRecord } from "../db/schema.js";

// All prompts live here — never inline in the service.
// This makes them easy to audit, version, and test independently.

type DiagnoseContext = {
  consoleErrors: string[];
  networkRequests: NetworkRequestRecord[];
  expected: string;
  actual: string;
  codeSnippet?: string;
  rulesAttempted: string[];
};

export function buildDiagnosePrompt(ctx: DiagnoseContext): string {
  const requestSummary = ctx.networkRequests
    .slice(0, 20) // Don't blow up the context window
    .map(
      (r) =>
        `  ${r.method} ${r.url} → ${r.status ?? "pending"} (${r.duration != null ? `${r.duration}ms` : "no response"})`
    )
    .join("\n");

  return `You are a senior developer debugging assistant. A developer is stuck and needs help identifying the ROOT CAUSE of their problem — not a fix, a diagnosis.

Given:
- Console errors:
${ctx.consoleErrors.length > 0 ? ctx.consoleErrors.map((e) => `  ${e}`).join("\n") : "  (none captured)"}

- Network requests:
${requestSummary || "  (none captured)"}

- What they expected: ${ctx.expected}

- What actually happened: ${ctx.actual}

- Code snippet: ${ctx.codeSnippet ?? "(not provided)"}

- Rules already checked that did not match: ${ctx.rulesAttempted.join(", ") || "(none)"}

Return a JSON object with exactly these fields:
{
  "category": "short category name (2-4 words)",
  "whereTo": "one specific place to look, one sentence",
  "suggestedQuestion": "a precise question they can paste into their AI agent right now"
}

Do not explain. Do not add extra fields. Return only valid JSON.`;
}
