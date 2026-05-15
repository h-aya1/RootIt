"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getDiagnoses } from "@/lib/api";

type DiagnosisSummary = Awaited<ReturnType<typeof getDiagnoses>>["diagnoses"][number];

function badgeClass(category: string) {
  if (category.toLowerCase().includes("auth")) return "bg-warning/10 text-warning border-warning/20";
  if (category.toLowerCase().includes("server")) return "bg-critical/10 text-critical border-critical/20";
  if (category.toLowerCase().includes("network") || category.toLowerCase().includes("cors"))
    return "bg-blue-500/10 text-blue-400 border-blue-500/20";
  if (category.toLowerCase().includes("silent"))
    return "bg-text-secondary-dark/10 text-text-secondary-dark border-text-secondary-dark/20";
  return "bg-accent/10 text-accent border-accent/20";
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

export default function HistoryPage() {
  const [diagnoses, setDiagnoses] = useState<DiagnosisSummary[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);

  async function load(p: number) {
    setLoading(true);
    try {
      const data = await getDiagnoses(p, 20);
      if (p === 1) setDiagnoses(data.diagnoses);
      else setDiagnoses((prev) => [...prev, ...data.diagnoses]);
      setHasMore(data.diagnoses.length === 20);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); }, []);

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-xl font-semibold text-text-primary-dark mb-6">
        Diagnosis History
      </h1>

      {loading && diagnoses.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 rounded border border-border-dark bg-border-dark/20 animate-pulse" />
          ))}
        </div>
      ) : diagnoses.length === 0 ? (
        <p className="text-text-secondary-dark text-sm">No diagnoses yet.</p>
      ) : (
        <>
          <div className="border border-border-dark rounded overflow-hidden divide-y divide-border-dark">
            {diagnoses.map((d) => (
              <Link
                key={d.id}
                href={`/diagnosis/${d.id}`}
                className="flex items-center gap-4 px-5 py-3.5 hover:bg-border-dark/30 transition-colors"
              >
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono border shrink-0 ${badgeClass(d.category)}`}
                >
                  {d.category}
                </span>
                <span className="text-sm text-text-primary-dark flex-1 truncate">
                  {d.whereTo}
                </span>
                {d.aiUsed && (
                  <span className="text-xs font-mono text-text-secondary-dark shrink-0">AI</span>
                )}
                <span className="text-xs font-mono text-text-secondary-dark shrink-0">
                  {timeAgo(d.createdAt)}
                </span>
              </Link>
            ))}
          </div>

          {hasMore && (
            <button
              onClick={() => {
                const next = page + 1;
                setPage(next);
                load(next);
              }}
              disabled={loading}
              className="mt-4 text-sm text-accent hover:underline disabled:opacity-60"
            >
              {loading ? "Loading…" : "Load more"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
