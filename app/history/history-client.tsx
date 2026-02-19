"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { LazyMotion, domAnimation, m } from "framer-motion";
import { Shield, ArrowLeft, TrendingUp, ExternalLink } from "lucide-react";
import { getScanStatus } from "@/lib/api";
import { GRADE_CONFIGS } from "@/lib/types";
import type { ScanResult } from "@/lib/types";

const SCAN_HISTORY_KEY = "trust_scan_ids";

const TrendChart = dynamic(() => import("./trend-chart").then((mod) => mod.TrendChart), {
  ssr: false,
  loading: () => (
    <div className="glass rounded-2xl p-6 mb-8">
      <div className="h-52 animate-pulse bg-white/5 rounded-xl" />
    </div>
  ),
});

interface HistoryScan extends ScanResult {
  created_at?: string;
}

function formatShortDate(dateStr?: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatFullDate(dateStr?: string): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function HistoryClient() {
  const router = useRouter();
  const [scans, setScans] = useState<HistoryScan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadHistory() {
      try {
        const stored = localStorage.getItem(SCAN_HISTORY_KEY);
        const ids: string[] = stored ? JSON.parse(stored) : [];

        if (ids.length === 0) {
          setLoading(false);
          return;
        }

        const results = await Promise.allSettled(
          ids.map((id) => getScanStatus(id))
        );

        const completed: HistoryScan[] = [];
        for (const result of results) {
          if (result.status === "fulfilled" && result.value.status === "completed") {
            completed.push(result.value);
          }
        }

        // Sort by completed_at descending
        completed.sort((a, b) => {
          const dateA = a.completed_at || a.started_at || "";
          const dateB = b.completed_at || b.started_at || "";
          return dateB.localeCompare(dateA);
        });

        setScans(completed);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }

    loadHistory();
  }, []);

  const trendData = scans
    .filter((s) => s.score !== undefined && s.score !== null)
    .reverse()
    .map((s) => ({
      date: formatShortDate(s.completed_at || s.started_at),
      score: s.score!,
      url: s.target_url,
    }));

  return (
    <LazyMotion features={domAnimation}>
      <div className="min-h-screen bg-background">
        {/* Background effects */}
        <div
          className="fixed inset-0 opacity-[0.02] pointer-events-none"
          style={{
            backgroundImage: `
              linear-gradient(rgba(0, 243, 255, 0.5) 1px, transparent 1px),
              linear-gradient(90deg, rgba(0, 243, 255, 0.5) 1px, transparent 1px)
            `,
            backgroundSize: "60px 60px",
          }}
        />
        <div className="fixed top-0 left-1/4 w-[600px] h-[600px] bg-neon-cyan/5 rounded-full blur-[80px] pointer-events-none" style={{ transform: "translateZ(0)" }} />

        <div className="relative z-10 max-w-5xl mx-auto px-6 py-8">
          {/* Header */}
          <m.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="flex items-center gap-4 mb-10"
          >
            <button
              onClick={() => router.back()}
              className="p-2 rounded-lg glass hover:bg-white/[0.06] transition-colors"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5 text-muted-foreground" />
            </button>
            <div className="relative">
              <Shield className="w-7 h-7 text-neon-cyan" />
              <div className="absolute inset-0 w-7 h-7 bg-neon-cyan/30 blur-lg" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">Scan History</h1>
          </m.div>

          {loading ? (
            <SkeletonUI />
          ) : scans.length === 0 ? (
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="glass rounded-2xl p-12 text-center"
            >
              <Shield className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
              <p className="text-lg text-muted-foreground mb-2">
                No scan history yet.
              </p>
              <p className="text-sm text-muted-foreground mb-6">
                Go back to the home page and run your first scan!
              </p>
              <button
                onClick={() => router.push("/")}
                className="px-6 py-2.5 rounded-xl bg-neon-cyan text-background font-semibold hover:bg-neon-cyan/90 transition-colors"
              >
                Go to Home
              </button>
            </m.div>
          ) : (
            <>
              {/* Trend Chart */}
              {trendData.length >= 2 && (
                <m.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.1 }}
                >
                  <div className="glass rounded-2xl p-6 mb-8">
                    <div className="flex items-center gap-3 mb-4">
                      <TrendingUp className="w-5 h-5 text-neon-cyan" />
                      <h2 className="text-lg font-semibold text-foreground">
                        Score Trend
                      </h2>
                    </div>
                    <TrendChart data={trendData} />
                  </div>
                </m.div>
              )}

              {/* History Table */}
              <m.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.2 }}
                className="glass rounded-2xl overflow-hidden"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/10">
                        <th className="text-left px-6 py-4 text-muted-foreground font-medium">URL</th>
                        <th className="text-center px-4 py-4 text-muted-foreground font-medium">Score</th>
                        <th className="text-center px-4 py-4 text-muted-foreground font-medium">Grade</th>
                        <th className="text-center px-4 py-4 text-muted-foreground font-medium">Date</th>
                        <th className="text-center px-4 py-4 text-muted-foreground font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scans.map((scan, index) => {
                        const gradeConfig = scan.grade ? GRADE_CONFIGS[scan.grade] : null;
                        return (
                          <m.tr
                            key={scan.scan_id}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.3, delay: 0.05 * index }}
                            className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="px-6 py-4">
                              <span className="text-foreground truncate block max-w-[300px]" title={scan.target_url}>
                                {scan.target_url.replace(/^https?:\/\//, "")}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <span className="text-foreground font-medium">
                                {scan.score ?? "-"}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-center">
                              {scan.grade ? (
                                <span className={`font-bold text-lg ${gradeConfig?.color || "text-gray-400"}`}>
                                  {scan.grade}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </td>
                            <td className="px-4 py-4 text-center text-muted-foreground">
                              {formatFullDate(scan.completed_at || scan.started_at)}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <button
                                onClick={() => router.push(`/report/${scan.scan_id}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neon-cyan hover:bg-neon-cyan/10 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Report
                              </button>
                            </td>
                          </m.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </m.div>
            </>
          )}
        </div>
      </div>
    </LazyMotion>
  );
}

function SkeletonUI() {
  return (
    <div className="space-y-8">
      <div className="glass rounded-2xl p-6">
        <div className="h-52 animate-pulse bg-white/5 rounded-xl" />
      </div>
      <div className="glass rounded-2xl p-6 space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse bg-white/5 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
