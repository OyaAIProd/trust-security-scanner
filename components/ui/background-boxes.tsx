"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";

const COLS = 20;
const ROWS = 12;

const COLORS = [
  "#00f3ff",
  "#00d4e0",
  "#0891b2",
  "#06b6d4",
  "#00b8cc",
  "#22d3ee",
];

function getColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

// Random intensity for variety
function getIntensity(): "low" | "mid" | "high" {
  const r = Math.random();
  if (r < 0.3) return "high";
  if (r < 0.65) return "mid";
  return "low";
}

const INTENSITY_MAP = {
  low: { bg: "30", border: "50", shadow: "25", blur: "8px" },
  mid: { bg: "45", border: "70", shadow: "40", blur: "12px" },
  high: { bg: "60", border: "90", shadow: "55", blur: "18px" },
};

export function Boxes({ className }: { className?: string }) {
  const [glowing, setGlowing] = useState<
    Record<string, { color: string; intensity: "low" | "mid" | "high" }>
  >({});
  const animFrameRef = useRef<number | null>(null);

  const triggerGlow = useCallback(
    (row: number, col: number, intensity?: "low" | "mid" | "high") => {
      const key = `${row}-${col}`;
      const color = getColor();
      const level = intensity || getIntensity();
      setGlowing((prev) => ({ ...prev, [key]: { color, intensity: level } }));

      const duration = level === "high" ? 1200 : level === "mid" ? 900 : 600;
      setTimeout(() => {
        setGlowing((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, duration);
    },
    []
  );

  // Random auto-glow — multiple cells at varying intervals
  useEffect(() => {
    let active = true;

    const scheduleNext = () => {
      if (!active) return;
      // Random delay between 150ms and 500ms for organic feel
      const delay = 150 + Math.random() * 350;
      animFrameRef.current = window.setTimeout(() => {
        // Sometimes light up 1-3 cells at once
        const count = Math.random() < 0.3 ? (Math.random() < 0.5 ? 3 : 2) : 1;
        for (let i = 0; i < count; i++) {
          const row = Math.floor(Math.random() * ROWS);
          const col = Math.floor(Math.random() * COLS);
          triggerGlow(row, col);
        }
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    return () => {
      active = false;
      if (animFrameRef.current) clearTimeout(animFrameRef.current);
    };
  }, [triggerGlow]);

  return (
    <div
      className={cn(
        "absolute inset-0 pointer-events-none overflow-hidden",
        className
      )}
    >
      <div
        className="pointer-events-auto grid w-full h-full"
        style={{
          gridTemplateColumns: `repeat(${COLS}, 1fr)`,
          gridTemplateRows: `repeat(${ROWS}, 1fr)`,
        }}
      >
        {Array.from({ length: ROWS * COLS }).map((_, i) => {
          const row = Math.floor(i / COLS);
          const col = i % COLS;
          const key = `${row}-${col}`;
          const glow = glowing[key];

          return (
            <div
              key={key}
              className="border border-white/[0.04] transition-all duration-700 ease-out"
              style={
                glow
                  ? {
                      background: `${glow.color}${INTENSITY_MAP[glow.intensity].bg}`,
                      borderColor: `${glow.color}${INTENSITY_MAP[glow.intensity].border}`,
                      boxShadow: `0 0 ${INTENSITY_MAP[glow.intensity].blur} ${glow.color}${INTENSITY_MAP[glow.intensity].shadow}, inset 0 0 8px ${glow.color}20`,
                    }
                  : {}
              }
              onMouseEnter={() => triggerGlow(row, col, "high")}
            />
          );
        })}
      </div>
    </div>
  );
}
