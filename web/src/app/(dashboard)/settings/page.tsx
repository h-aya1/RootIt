"use client";

import { useEffect, useState } from "react";
import { getMe, updateProvider, deleteAccount, logout } from "@/lib/api";
import { useRouter } from "next/navigation";

type User = Awaited<ReturnType<typeof getMe>>;

type Provider = "groq" | "openai" | "anthropic";

const PROVIDERS: Array<{ id: Provider; name: string }> = [
  { id: "groq", name: "Groq" },
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
];

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  // Provider update state
  const [newProvider, setNewProvider] = useState<Provider>("groq");
  const [newApiKey, setNewApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savingProvider, setSavingProvider] = useState(false);
  const [providerMsg, setProviderMsg] = useState("");

  // Delete account state
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    getMe().then(setUser).catch(() => {});
  }, []);

  async function handleSaveProvider(e: React.FormEvent) {
    e.preventDefault();
    setSavingProvider(true);
    setProviderMsg("");
    try {
      await updateProvider(newProvider, newApiKey);
      setProviderMsg("Saved.");
      setNewApiKey("");
      setUser((u) => u ? { ...u, aiProvider: newProvider } : u);
    } catch (err) {
      setProviderMsg(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingProvider(false);
    }
  }

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError("");
    setDeleting(true);
    try {
      await deleteAccount(confirmEmail);
      await logout();
      router.push("/");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="p-8 max-w-xl">
      <h1 className="text-xl font-semibold text-text-primary-dark mb-8">Settings</h1>

      {/* Account */}
      <section className="mb-10">
        <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
          Account
        </h2>
        <div className="border border-border-dark rounded p-5">
          <div className="text-sm text-text-secondary-dark mb-1">Email</div>
          <div className="text-sm text-text-primary-dark font-mono">
            {user?.email ?? "—"}
          </div>
        </div>
      </section>

      {/* AI Provider */}
      <section className="mb-10">
        <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-1">
          AI Provider
        </h2>
        <p className="text-xs text-text-secondary-dark mb-4">
          Current:{" "}
          <span className="text-text-primary-dark">
            {user?.aiProvider ?? "not set"}
          </span>
        </p>
        <form
          onSubmit={handleSaveProvider}
          className="border border-border-dark rounded p-5 space-y-4"
        >
          <div>
            <label className="block text-sm mb-1.5">Provider</label>
            <select
              value={newProvider}
              onChange={(e) => setNewProvider(e.target.value as Provider)}
              className="w-full border border-border-dark rounded px-3 py-2 text-sm bg-bg-dark text-text-primary-dark focus:outline-none focus:ring-1 focus:ring-accent"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1.5">New API Key</label>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
                required
                className="w-full border border-border-dark rounded px-3 py-2 text-sm bg-transparent font-mono focus:outline-none focus:ring-1 focus:ring-accent pr-16"
                placeholder="sk-..."
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-text-secondary-dark hover:text-text-primary-dark"
              >
                {showKey ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          {providerMsg && (
            <p className={`text-sm ${providerMsg === "Saved." ? "text-success" : "text-critical"}`}>
              {providerMsg}
            </p>
          )}
          <button
            type="submit"
            disabled={savingProvider}
            className="gradient-accent text-white px-5 py-2 rounded text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            {savingProvider ? "Saving…" : "Save"}
          </button>
        </form>
      </section>

      {/* Danger zone */}
      <section>
        <h2 className="text-xs font-mono text-critical uppercase tracking-widest mb-4">
          Danger Zone
        </h2>
        <form
          onSubmit={handleDelete}
          className="border border-critical/30 rounded p-5 space-y-4 bg-critical/5"
        >
          <div>
            <p className="text-sm text-text-primary-dark mb-1 font-medium">
              Delete account
            </p>
            <p className="text-xs text-text-secondary-dark mb-4">
              This permanently deletes your account and all diagnoses. Type your email to confirm.
            </p>
            <input
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              required
              placeholder={user?.email ?? "your@email.com"}
              className="w-full border border-critical/30 rounded px-3 py-2 text-sm bg-transparent focus:outline-none focus:ring-1 focus:ring-critical"
            />
          </div>
          {deleteError && <p className="text-sm text-critical">{deleteError}</p>}
          <button
            type="submit"
            disabled={deleting}
            className="bg-critical text-white px-5 py-2 rounded text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            {deleting ? "Deleting…" : "Delete my account"}
          </button>
        </form>
      </section>
    </div>
  );
}
