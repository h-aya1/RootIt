import type { NetworkRequestRecord } from "../db/schema.js";
import type { DiagnosisResult } from "../diagnosis/rules.js";
import { buildDiagnosePrompt } from "./prompts.js";

// We import SDKs lazily (dynamic import) so the server starts even if an SDK
// is missing — the error surfaces only when that provider is actually called.

type Provider = "groq" | "openai" | "anthropic";

type DiagnoseContext = {
  consoleErrors: string[];
  networkRequests: NetworkRequestRecord[];
  expected: string;
  actual: string;
  codeSnippet?: string;
  rulesAttempted: string[];
};

const FALLBACK: DiagnosisResult = {
  matched: false,
  confidence: "low",
  category: "Parse Error",
  whereTo:
    "The AI returned an unexpected response. Try again or rephrase what you expected and what happened.",
  suggestedQuestion: "",
};

function parseAIResponse(raw: string): DiagnosisResult {
  // Strip markdown code fences if the model wraps its JSON
  const cleaned = raw.replace(/^```(?:json)?\n?/m, "").replace(/\n?```$/m, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as {
      category?: unknown;
      whereTo?: unknown;
      suggestedQuestion?: unknown;
    };
    if (
      typeof parsed.category !== "string" ||
      typeof parsed.whereTo !== "string" ||
      typeof parsed.suggestedQuestion !== "string"
    ) {
      return FALLBACK;
    }
    return {
      matched: true,
      confidence: "medium",
      category: parsed.category,
      whereTo: parsed.whereTo,
      suggestedQuestion: parsed.suggestedQuestion,
      ruleMatched: undefined,
    };
  } catch {
    return FALLBACK;
  }
}

async function callGroq(apiKey: string, prompt: string): Promise<string> {
  const { default: Groq } = await import("groq-sdk");
  const client = new Groq({ apiKey });
  const response = await client.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 512,
    temperature: 0.2, // Low temp for deterministic JSON output
  });
  return response.choices[0]?.message?.content ?? "";
}

async function callOpenAI(apiKey: string, prompt: string): Promise<string> {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey });
  const response = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 512,
    temperature: 0.2,
    response_format: { type: "json_object" },
  });
  return response.choices[0]?.message?.content ?? "";
}

async function callAnthropic(apiKey: string, prompt: string): Promise<string> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 512,
    messages: [{ role: "user", content: prompt }],
  });
  const block = response.content[0];
  return block.type === "text" ? block.text : "";
}

export async function diagnoseWithAI(
  provider: Provider,
  decryptedKey: string,
  context: DiagnoseContext
): Promise<DiagnosisResult> {
  const prompt = buildDiagnosePrompt(context);

  let raw: string;
  try {
    if (provider === "groq") {
      raw = await callGroq(decryptedKey, prompt);
    } else if (provider === "openai") {
      raw = await callOpenAI(decryptedKey, prompt);
    } else {
      raw = await callAnthropic(decryptedKey, prompt);
    }
  } catch (err) {
    // Don't leak the raw error — it may contain key fragments in headers
    const message = err instanceof Error ? err.message : "Unknown AI error";
    console.error(`[ai] ${provider} call failed: ${message}`);
    return {
      ...FALLBACK,
      whereTo: `AI provider error: ${message}. Check your API key in settings.`,
    };
  }

  return parseAIResponse(raw);
}
