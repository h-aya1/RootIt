"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getDiagnoses, getDiagnosisStats } from "@/lib/api";

type Stats = {
  total: number;
  ruleMatchedCount: number;
  aiUsedCount: number;
  thisWeek: number;
  topCategories: Array<{ category: string; cnt: number }>;
};

type DiagnosisSummary = {
  id: string;
  category: string;
  whereTo: string;
  aiUsed: boolean;
  isPublic: boolean;
  createdAt: string;
};

const CATEGORY_BADGE: Record<string, { cls: string; type: string }> = {
  "State/Timing Issue": { cls: "bg-accent/10 text-accent border-accent/20", type: "state" },
  "Null Reference": { cls: "bg-accent/10 text-accent border-accent/20", type: "state" },
  "Backend Configuration": { cls: "bg-blue-500/10 text-blue-400 border-blue-500/20", type: "network" },
  "Network/CORS Issue": { cls: "bg-blue-500/10 text-blue-400 border-blue-500/20", type: "network" },
  "Auth Issue": { cls: "bg-warning/10 text-warning border-warning/20", type: "auth" },
  "Server Error": { cls: "bg-critical/10 text-critical border-critical/20", type: "server" },
  "Silent Failure": { cls: "bg-text-secondary-dark/10 text-text-secondary-dark border-text-secondary-dark/20", type: "silent" },
};

function badgeClass(category: string) {
  return (
    CATEGORY_BADGE[category]?.cls ??
    "bg-text-secondary-dark/10 text-text-secondary-dark border-text-secondary-dark/20"
  );
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function DashboardPage() {
  const [diagnoses, setDiagnoses] = useState<DiagnosisSummary[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getDiagnoses(1, 3), getDiagnosisStats()])
      .then(([d, s]) => {
        setDiagnoses(d.diagnoses);
        setStats(s);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const ruleRate =
    stats && stats.total > 0
      ? Math.round((stats.ruleMatchedCount / stats.total) * 100)
      : null;

  return (
    <div className="p-8 max-w-3xl">
      {/* Stats panel */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
        {[
          {
            label: "Total diagnoses",
            value: loading ? "—" : String(stats?.total ?? 0),
          },
          {
            label: "This week",
            value: loading ? "—" : String(stats?.thisWeek ?? 0),
          },
          {
            label: "Rule match rate",
            value: loading ? "—" : ruleRate !== null ? `${ruleRate}%` : "—",
          },
          {
            label: "Top category",
            value: loading
              ? "—"
              : stats?.topCategories[0]?.category.split("/")[0].trim() ?? "—",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="border border-border-dark rounded p-4"
          >
            <p className="text-2xl font-semibold text-text-primary-dark mb-1">
              {stat.value}
            </p>
            <p className="text-xs text-text-secondary-dark font-mono">
              {stat.label}
            </p>
          </div>
        ))}
      </div>

      <h1 className="text-xl font-semibold text-text-primary-dark mb-1">
        Recent Diagnoses
      </h1>
      <p className="text-sm text-text-secondary-dark mb-8">
        Open the extension to run a new diagnosis.
      </p>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded border border-border-dark bg-border-dark/20 animate-pulse" />
          ))}
        </div>
      ) : diagnoses.length === 0 ? (
        <div className="border border-border-dark rounded p-10 text-center">
          <div className="w-8 h-8 rounded bg-border-dark mx-auto mb-4" />
          <p className="text-text-primary-dark font-medium mb-1">No diagnoses yet</p>
          <p className="text-sm text-text-secondary-dark">
            Click the RootIt extension icon in Chrome, describe what broke, and hit Diagnose.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {diagnoses.map((d) => (
            <Link
              key={d.id}
              href={`/diagnosis/${d.id}`}
              className="block border border-border-dark rounded p-5 hover:border-text-secondary-dark transition-colors group"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono border ${badgeClass(d.category)}`}
                    >
                      {d.category}
                    </span>
                    {d.aiUsed && (
                      <span className="text-xs font-mono text-text-secondary-dark border border-border-dark px-2 py-0.5 rounded">
                        AI
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-text-primary-dark truncate">{d.whereTo}</p>
                </div>
                <span className="text-xs font-mono text-text-secondary-dark shrink-0">
                  {timeAgo(d.createdAt)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {diagnoses.length > 0 && (
        <Link
          href="/history"
          className="mt-4 inline-block text-sm text-accent hover:underline"
        >
          View all →
        </Link>
      )}
    </div>
  );
}
