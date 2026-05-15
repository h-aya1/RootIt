"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getDiagnosis, shareDiagnosis } from "@/lib/api";

type DiagnosisDetail = Awaited<ReturnType<typeof getDiagnosis>>;

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="text-xs text-accent hover:text-accent/80 transition-colors font-medium shrink-0"
    >
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

export default function DiagnosisDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [diagnosis, setDiagnosis] = useState<DiagnosisDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);

  useEffect(() => {
    getDiagnosis(id)
      .then(setDiagnosis)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  async function handleShare() {
    if (!diagnosis) return;
    setSharing(true);
    try {
      const { slug } = await shareDiagnosis(id);
      const link = `${window.location.origin}/shared/${slug}`;
      setShareLink(link);
      await navigator.clipboard.writeText(link);
    } finally {
      setSharing(false);
    }
  }

  if (loading) {
    return (
      <div className="p-8 max-w-3xl space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded border border-border-dark bg-border-dark/20 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!diagnosis) {
    return (
      <div className="p-8 text-text-secondary-dark">Diagnosis not found.</div>
    );
  }

  const badgeCls =
    diagnosis.category.toLowerCase().includes("auth")
      ? "bg-warning/10 text-warning border-warning/20"
      : diagnosis.category.toLowerCase().includes("server")
      ? "bg-critical/10 text-critical border-critical/20"
      : diagnosis.category.toLowerCase().includes("network") ||
        diagnosis.category.toLowerCase().includes("cors")
      ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
      : diagnosis.category.toLowerCase().includes("silent")
      ? "bg-text-secondary-dark/10 text-text-secondary-dark border-text-secondary-dark/20"
      : "bg-accent/10 text-accent border-accent/20";

  return (
    <div className="p-8 max-w-3xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-mono border ${badgeCls}`}
          >
            {diagnosis.category}
          </span>
          {diagnosis.aiUsed && (
            <span className="text-xs font-mono text-text-secondary-dark border border-border-dark px-2 py-0.5 rounded">
              AI
            </span>
          )}
          <span className="text-xs font-mono text-text-secondary-dark">
            {timeAgo(diagnosis.createdAt)}
          </span>
        </div>
        <button
          onClick={handleShare}
          disabled={sharing}
          className="text-sm text-text-secondary-dark hover:text-text-primary-dark border border-border-dark rounded px-3 py-1.5 transition-colors disabled:opacity-60"
        >
          {sharing ? "Generating…" : shareLink ? "Link copied!" : "Share"}
        </button>
      </div>

      {/* Section 1: What you reported */}
      <section className="mb-8">
        <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
          What you reported
        </h2>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="border border-border-dark rounded p-4">
            <p className="text-xs text-text-secondary-dark mb-2">Expected</p>
            <p className="text-sm text-text-primary-dark">{diagnosis.expected}</p>
          </div>
          <div className="border border-border-dark rounded p-4">
            <p className="text-xs text-text-secondary-dark mb-2">Actual</p>
            <p className="text-sm text-text-primary-dark">{diagnosis.actual}</p>
          </div>
        </div>
        {diagnosis.codeSnippet && (
          <div className="border border-border-dark rounded p-4">
            <p className="text-xs text-text-secondary-dark mb-2">Code snippet</p>
            <pre className="text-xs font-mono text-text-primary-dark overflow-x-auto whitespace-pre-wrap">
              {diagnosis.codeSnippet}
            </pre>
          </div>
        )}
      </section>

      {/* Section 2: What RootIt found */}
      <section className="mb-8">
        <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
          What RootIt found
        </h2>
        {diagnosis.consoleErrors.length > 0 && (
          <div className="border border-border-dark rounded p-4 mb-4">
            <p className="text-xs text-text-secondary-dark mb-2">Console errors</p>
            <div className="space-y-1">
              {diagnosis.consoleErrors.map((e, i) => (
                <div
                  key={i}
                  className="bg-critical/5 border border-critical/15 rounded px-3 py-1.5"
                >
                  <code className="text-xs font-mono text-critical">{e}</code>
                </div>
              ))}
            </div>
          </div>
        )}
        {diagnosis.networkRequests.length > 0 && (
          <div className="border border-border-dark rounded p-4">
            <p className="text-xs text-text-secondary-dark mb-2">Network requests</p>
            <div className="space-y-1">
              {diagnosis.networkRequests.slice(0, 10).map((r, i) => (
                <div key={i} className="flex items-center gap-3 text-xs font-mono">
                  <span className="text-text-secondary-dark w-12 shrink-0">{r.method}</span>
                  <span className="text-text-primary-dark flex-1 truncate">{r.url}</span>
                  <span
                    className={
                      r.status === null
                        ? "text-text-secondary-dark"
                        : r.status >= 400
                        ? "text-critical"
                        : "text-success"
                    }
                  >
                    {r.status ?? "pending"}
                  </span>
                  {r.duration !== null && (
                    <span className="text-text-secondary-dark">{r.duration}ms</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: The diagnosis */}
      <section>
        <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
          The diagnosis
        </h2>
        <div className="border border-border-dark rounded p-5 mb-4">
          <p className="text-xs text-text-secondary-dark mb-2">Where to look</p>
          <p className="text-sm text-text-primary-dark">{diagnosis.whereTo}</p>
        </div>
        <div className="border border-accent/30 rounded p-5 bg-accent/5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-text-secondary-dark">Paste this into your AI agent</p>
            <CopyButton text={diagnosis.suggestedQuestion} />
          </div>
          <pre className="text-sm font-mono text-text-primary-dark whitespace-pre-wrap leading-relaxed">
            {diagnosis.suggestedQuestion}
          </pre>
        </div>
      </section>
    </div>
  );
}
