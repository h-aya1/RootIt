"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getPublicDiagnosis } from "@/lib/api";
import Link from "next/link";

type PublicDiagnosis = Awaited<ReturnType<typeof getPublicDiagnosis>>;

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

export default function SharedDiagnosisPage() {
  const { slug } = useParams<{ slug: string }>();
  const [diagnosis, setDiagnosis] = useState<PublicDiagnosis | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    getPublicDiagnosis(slug)
      .then(setDiagnosis)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-dark p-8 max-w-3xl mx-auto space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded border border-border-dark bg-border-dark/20 animate-pulse" />
        ))}
      </div>
    );
  }

  if (notFound || !diagnosis) {
    return (
      <div className="min-h-screen bg-bg-dark flex items-center justify-center">
        <div className="text-center">
          <p className="text-text-primary-dark font-medium mb-2">Diagnosis not found</p>
          <p className="text-sm text-text-secondary-dark mb-4">This link may be invalid or has been removed.</p>
          <Link href="/" className="text-accent hover:underline text-sm">
            Go to RootIt →
          </Link>
        </div>
      </div>
    );
  }

  const badgeCls =
    diagnosis.category.toLowerCase().includes("auth")
      ? "bg-warning/10 text-warning border-warning/20"
      : diagnosis.category.toLowerCase().includes("server")
      ? "bg-critical/10 text-critical border-critical/20"
      : diagnosis.category.toLowerCase().includes("network") || diagnosis.category.toLowerCase().includes("cors")
      ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
      : "bg-accent/10 text-accent border-accent/20";

  return (
    <div className="min-h-screen bg-bg-dark text-text-primary-dark">
      {/* Banner */}
      <div className="border-b border-border-dark px-6 py-3 flex items-center justify-between max-w-5xl mx-auto">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded gradient-accent inline-block" />
          <span className="text-sm text-text-secondary-dark">
            Diagnosed with{" "}
            <Link href="/" className="text-text-primary-dark hover:text-accent transition-colors">
              RootIt
            </Link>
          </span>
        </div>
        <Link
          href="/"
          className="text-xs text-accent hover:underline"
        >
          Try it yourself →
        </Link>
      </div>

      <div className="max-w-3xl mx-auto p-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <span className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-mono border ${badgeCls}`}>
            {diagnosis.category}
          </span>
          {diagnosis.aiUsed && (
            <span className="text-xs font-mono text-text-secondary-dark border border-border-dark px-2 py-0.5 rounded">
              AI
            </span>
          )}
          <span className="text-xs font-mono text-text-secondary-dark">
            {new Date(diagnosis.createdAt).toLocaleDateString()}
          </span>
        </div>

        {/* What was reported */}
        <section className="mb-8">
          <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
            What was reported
          </h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="border border-border-dark rounded p-4">
              <p className="text-xs text-text-secondary-dark mb-2">Expected</p>
              <p className="text-sm">{diagnosis.expected}</p>
            </div>
            <div className="border border-border-dark rounded p-4">
              <p className="text-xs text-text-secondary-dark mb-2">Actual</p>
              <p className="text-sm">{diagnosis.actual}</p>
            </div>
          </div>
          {diagnosis.codeSnippet && (
            <div className="border border-border-dark rounded p-4">
              <p className="text-xs text-text-secondary-dark mb-2">Code snippet</p>
              <pre className="text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                {diagnosis.codeSnippet}
              </pre>
            </div>
          )}
        </section>

        {/* Errors found */}
        {diagnosis.consoleErrors.length > 0 && (
          <section className="mb-8">
            <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
              Errors captured
            </h2>
            <div className="space-y-1">
              {diagnosis.consoleErrors.map((e, i) => (
                <div key={i} className="bg-critical/5 border border-critical/15 rounded px-3 py-1.5">
                  <code className="text-xs font-mono text-critical">{e}</code>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Diagnosis */}
        <section>
          <h2 className="text-xs font-mono text-text-secondary-dark uppercase tracking-widest mb-4">
            The diagnosis
          </h2>
          <div className="border border-border-dark rounded p-5 mb-4">
            <p className="text-xs text-text-secondary-dark mb-2">Where to look</p>
            <p className="text-sm">{diagnosis.whereTo}</p>
          </div>
          <div className="border border-accent/30 rounded p-5 bg-accent/5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs text-text-secondary-dark">Paste this into your AI agent</p>
              <CopyButton text={diagnosis.suggestedQuestion} />
            </div>
            <pre className="text-sm font-mono whitespace-pre-wrap leading-relaxed">
              {diagnosis.suggestedQuestion}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
