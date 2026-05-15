"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProvider } from "@/lib/api";

type Provider = "groq" | "openai" | "anthropic";

const PROVIDERS: Array<{
  id: Provider;
  name: string;
  badge?: string;
  description: string;
  keyLink: string;
  keyHint: string;
}> = [
  {
    id: "groq",
    name: "Groq",
    badge: "Free · Recommended",
    description: "Llama 3.3 70B. Fast, free tier available, no credit card needed.",
    keyLink: "https://console.groq.com/keys",
    keyHint: "Get your key at console.groq.com/keys",
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4o mini. Requires a paid OpenAI account.",
    keyLink: "https://platform.openai.com/api-keys",
    keyHint: "Get your key at platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    description: "Claude Haiku. Requires an Anthropic Console account.",
    keyLink: "https://console.anthropic.com/settings/keys",
    keyHint: "Get your key at console.anthropic.com",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1); // 1: pick provider, 2: paste key, 3: install extension
  const [selectedProvider, setSelectedProvider] = useState<Provider>("groq");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const provider = PROVIDERS.find((p) => p.id === selectedProvider)!;

  async function handleSaveKey() {
    setError("");
    if (apiKey.trim().length < 10) {
      setError("That key looks too short. Paste the full key from your provider.");
      return;
    }
    setLoading(true);
    try {
      await updateProvider(selectedProvider, apiKey.trim());
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save key");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg-dark text-text-primary-dark flex flex-col">
      {/* Progress bar */}
      <div className="h-0.5 bg-border-dark">
        <div
          className="h-full bg-accent transition-all duration-300"
          style={{ width: `${(step / 3) * 100}%` }}
        />
      </div>

      {/* Step indicator */}
      <div className="flex items-center justify-center gap-2 pt-8 pb-2">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono transition-colors ${
              s === step
                ? "bg-accent text-white"
                : s < step
                ? "bg-accent/30 text-accent"
                : "bg-border-dark text-text-secondary-dark"
            }`}
          >
            {s}
          </div>
        ))}
      </div>

      <div className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-lg">

          {/* Step 1: Pick provider */}
          {step === 1 && (
            <div>
              <h1 className="text-2xl font-semibold mb-2">Pick your AI provider</h1>
              <p className="text-text-secondary-dark text-sm mb-8">
                Used only when our rule engine can't identify the pattern. Your key is encrypted before storage.
              </p>
              <div className="space-y-3 mb-8">
                {PROVIDERS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedProvider(p.id)}
                    className={`w-full text-left border rounded p-4 transition-colors ${
                      selectedProvider === p.id
                        ? "border-accent bg-accent/5"
                        : "border-border-dark hover:border-text-secondary-dark"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-sm">{p.name}</span>
                      {p.badge && (
                        <span className="text-xs bg-success/10 text-success border border-success/20 px-2 py-0.5 rounded font-mono">
                          {p.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary-dark">{p.description}</p>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setStep(2)}
                className="w-full gradient-accent text-white py-3 rounded font-medium hover:opacity-90 transition-opacity"
              >
                Continue with {PROVIDERS.find((p) => p.id === selectedProvider)?.name}
              </button>
            </div>
          )}

          {/* Step 2: Paste API key */}
          {step === 2 && (
            <div>
              <h1 className="text-2xl font-semibold mb-2">Paste your {provider.name} key</h1>
              <p className="text-text-secondary-dark text-sm mb-2">
                {provider.keyHint}
              </p>
              <a
                href={provider.keyLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-accent hover:underline block mb-8"
              >
                Open {provider.name} dashboard →
              </a>

              <div className="mb-4">
                <label className="block text-sm mb-1.5">API Key</label>
                <div className="relative">
                  <input
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full border border-border-dark rounded px-3 py-2.5 text-sm bg-transparent font-mono focus:outline-none focus:ring-1 focus:ring-accent transition-shadow pr-16"
                    placeholder="sk-..."
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-text-secondary-dark hover:text-text-primary-dark transition-colors"
                  >
                    {showKey ? "Hide" : "Show"}
                  </button>
                </div>
                <p className="text-xs text-text-secondary-dark mt-2">
                  Encrypted with AES-256 before we store it. We never log or transmit raw keys.
                </p>
              </div>

              {error && <p className="text-sm text-critical mb-4">{error}</p>}

              <div className="flex gap-3">
                <button
                  onClick={() => setStep(1)}
                  className="flex-1 border border-border-dark text-text-primary-dark py-3 rounded font-medium hover:bg-border-dark transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleSaveKey}
                  disabled={loading}
                  className="flex-[2] gradient-accent text-white py-3 rounded font-medium hover:opacity-90 transition-opacity disabled:opacity-60"
                >
                  {loading ? "Saving…" : "Save key"}
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Install extension */}
          {step === 3 && (
            <div className="text-center">
              <div className="w-12 h-12 rounded gradient-accent mx-auto mb-6" />
              <h1 className="text-2xl font-semibold mb-2">Install the extension</h1>
              <p className="text-text-secondary-dark text-sm mb-8 max-w-sm mx-auto">
                The extension captures console errors and network requests in the background while you work — no manual setup needed.
              </p>

              <a
                href="#"
                className="inline-block gradient-accent text-white px-8 py-3 rounded font-medium hover:opacity-90 transition-opacity mb-4"
              >
                Add to Chrome
              </a>

              <div className="block">
                <button
                  onClick={() => router.push("/dashboard")}
                  className="text-sm text-text-secondary-dark hover:text-text-primary-dark transition-colors"
                >
                  Skip for now — go to dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
