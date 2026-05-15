"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { register } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.documentElement.classList.remove("dark");
    return () => document.documentElement.classList.add("dark");
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setLoading(true);
    try {
      const data = await register(email, password);
      syncTokenToExtension(data.accessToken);
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  }

  function syncTokenToExtension(token: string) {
    const extId = document.documentElement.dataset.rootitExtensionId;
    if (!extId) return;
    try {
      type ChromeWithRuntime = { chrome?: { runtime?: { sendMessage(id: string, msg: unknown): void } } };
      (window as unknown as ChromeWithRuntime).chrome?.runtime?.sendMessage(extId, {
        type: "SET_ACCESS_TOKEN",
        token,
        webAppBase: window.location.origin,
      });
    } catch {
      // Extension not installed — ignore silently
    }
  }

  return (
    <div className="min-h-screen bg-bg-light flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2 mb-8">
          <span className="w-6 h-6 rounded gradient-accent inline-block" />
          <span className="font-semibold text-text-primary-light">RootIt</span>
        </div>

        <div className="border border-border-light rounded bg-white p-8">
          <h1 className="text-xl font-semibold text-text-primary-light mb-1">
            Create an account
          </h1>
          <p className="text-sm text-text-secondary-light mb-6">
            Free forever. No credit card.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-text-primary-light mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full border border-border-light rounded px-3 py-2 text-sm text-text-primary-light bg-white focus:outline-none focus:ring-1 focus:ring-accent transition-shadow"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="block text-sm text-text-primary-light mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className="w-full border border-border-light rounded px-3 py-2 text-sm text-text-primary-light bg-white focus:outline-none focus:ring-1 focus:ring-accent transition-shadow"
                placeholder="Min. 8 characters"
              />
            </div>

            {error && (
              <p className="text-sm text-critical">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full gradient-accent text-white py-2.5 rounded text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>

          <p className="mt-5 text-sm text-center text-text-secondary-light">
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
