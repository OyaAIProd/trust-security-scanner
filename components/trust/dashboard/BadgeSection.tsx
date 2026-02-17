"use client";

import { motion } from "framer-motion";
import { Award, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BadgeResponse } from "@/lib/api";

interface BadgeSectionProps {
  badge: BadgeResponse | null;
  grade: string;
  vulnsCount: number;
  isGeneratingBadge: boolean;
  onGenerateBadge: () => void;
}

export function BadgeSection({
  badge,
  grade,
  vulnsCount,
  isGeneratingBadge,
  onGenerateBadge,
}: BadgeSectionProps) {
  if (badge) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mt-8"
      >
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <Award className="w-6 h-6 text-neon-cyan" />
            <h2 className="text-xl font-semibold text-foreground">
              Your Trust Badge
            </h2>
          </div>

          <div className="flex flex-col items-center justify-center glass-strong rounded-xl p-8">
            <p className="text-sm text-muted-foreground mb-4">Preview</p>
            <img
              src={badge.badge_url}
              alt={`Trust Score: ${grade}`}
              className="h-8"
            />
            <a
              href={badge.badge_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 text-xs text-neon-cyan hover:underline flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              Open in new tab
            </a>
          </div>
        </div>
      </motion.div>
    );
  }

  if (vulnsCount === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        className="mt-8"
      >
        <div className="glass rounded-2xl p-6 text-center">
          <Award className="w-12 h-12 text-neon-cyan mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">
            Celebrate Your Security!
          </h3>
          <p className="text-muted-foreground mb-4">
            Show off your perfect score with a Trust Badge on your README.
          </p>
          <Button
            onClick={onGenerateBadge}
            disabled={isGeneratingBadge}
            aria-label={isGeneratingBadge ? "Generating trust badge" : "Generate trust badge for your README"}
            className="bg-neon-cyan text-background hover:bg-neon-cyan/90"
          >
            {isGeneratingBadge ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Award className="w-4 h-4 mr-2" />
            )}
            Generate Trust Badge
          </Button>
        </div>
      </motion.div>
    );
  }

  return null;
}
