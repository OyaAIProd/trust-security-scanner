"use client";

import { motion } from "framer-motion";
import { SEVERITY_CONFIGS, TIER_CONFIGS, classifyTier } from "@/lib/types";
import type { ScoreBreakdownItem } from "@/lib/types";

interface ScoreBreakdownProps {
  items: ScoreBreakdownItem[];
  score: number;
}

export function ScoreBreakdown({ items, score }: ScoreBreakdownProps) {
  // Filter out zero-deduction items and cap-info items for the main list
  const deductionItems = items.filter(
    (item) => item.actual_deduction > 0 && !item.template_id.startsWith("_cap_")
  );
  const totalDeduction = deductionItems.reduce(
    (sum, item) => sum + item.actual_deduction,
    0
  );

  if (deductionItems.length === 0) return null;

  const severityOrder = ["critical", "high", "medium", "low", "info"];
  const sorted = [...deductionItems].sort(
    (a, b) =>
      severityOrder.indexOf(a.severity) - severityOrder.indexOf(b.severity) ||
      b.actual_deduction - a.actual_deduction
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.25 }}
      className="glass rounded-2xl p-6 mb-10"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
          Score Breakdown
        </h3>
        <span className="text-sm font-mono text-red-400">
          -{totalDeduction} pts
        </span>
      </div>

      {/* Deduction list */}
      <div className="space-y-2 mb-4">
        {sorted.map((item, idx) => {
          const sevConfig =
            SEVERITY_CONFIGS[item.severity as keyof typeof SEVERITY_CONFIGS] ||
            SEVERITY_CONFIGS.info;

          return (
            <div
              key={`${item.template_id}-${idx}`}
              className="flex items-center justify-between py-2 px-3 rounded-lg bg-white/[0.02] hover:bg-white/[0.04] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${sevConfig.bgColor} ${sevConfig.color} shrink-0`}
                >
                  {item.severity}
                </span>
                <span className="text-sm text-foreground truncate">
                  {item.name}
                </span>
                {(() => {
                  const tier = classifyTier(item.severity, item.template_id);
                  const tierConfig = TIER_CONFIGS[tier];
                  return (
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${tierConfig.bgColor} ${tierConfig.color} shrink-0 hidden sm:inline`}
                    >
                      {tierConfig.label}
                    </span>
                  );
                })()}
              </div>
              <div className="flex items-center gap-4 shrink-0 ml-3">
                {item.locations > 1 && (
                  <span className="text-xs text-muted-foreground">
                    {item.locations} locs &times; {item.weight.toFixed(1)}x
                  </span>
                )}
                <span className="text-sm font-mono text-red-400 w-12 text-right">
                  -{item.actual_deduction}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary footer */}
      <div className="border-t border-white/10 pt-3 flex justify-end">
        <div className="flex items-center gap-2 text-sm">
          <span className="px-2.5 py-1 rounded-lg bg-white/5 text-foreground font-mono font-medium">
            100
          </span>
          <span className="text-red-400 font-mono font-semibold">
            − {totalDeduction}
          </span>
          <span className="text-muted-foreground">=</span>
          <span className="px-2.5 py-1 rounded-lg bg-neon-cyan/10 border border-neon-cyan/30 text-neon-cyan font-mono font-bold">
            {score}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
