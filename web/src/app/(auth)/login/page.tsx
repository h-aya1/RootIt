"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Light mode for auth pages
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    return () => document.documentElement.classList.add("dark");
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      syncTokenToExtension(data.accessToken);
      if (data.user.aiProvider) {
        router.push("/dashboard");
      } else {
        router.push("/onboarding");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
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
      // Extension not installed or not responding — ignore silently
    }
  }

  return (
    <div className="min-h-screen bg-bg-light flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <span className="w-6 h-6 rounded gradient-accent inline-block" />
          <span className="font-semibold text-text-primary-light">RootIt</span>
        </div>

        <div className="border border-border-light rounded bg-white p-8">
          <h1 className="text-xl font-semibold text-text-primary-light mb-1">
            Welcome back
          </h1>
          <p className="text-sm text-text-secondary-light mb-6">
            Log in to your account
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
                className="w-full border border-border-light rounded px-3 py-2 text-sm text-text-primary-light bg-white focus:outline-none focus:ring-1 focus:ring-accent transition-shadow"
                placeholder="••••••••"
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
              {loading ? "Logging in…" : "Log in"}
            </button>
          </form>

          <p className="mt-5 text-sm text-center text-text-secondary-light">
            No account?{" "}
            <Link href="/signup" className="text-accent hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
