"use client";

import React, { useEffect, useState, useCallback } from "react";
import { cn } from "@/lib/utils";

const COLS = 20;
const ROWS = 12;

const COLORS = [
  "#00f3ff",
  "#00d4e0",
  "#0891b2",
  "#06b6d4",
  "#00b8cc",
];

function getColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

export function Boxes({ className }: { className?: string }) {
  const [glowing, setGlowing] = useState<Record<string, string>>({});

  const triggerGlow = useCallback((row: number, col: number) => {
    const key = `${row}-${col}`;
    const color = getColor();
    setGlowing((prev) => ({ ...prev, [key]: color }));
    setTimeout(() => {
      setGlowing((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 700);
  }, []);

  // Random auto-glow
  useEffect(() => {
    const interval = setInterval(() => {
      const row = Math.floor(Math.random() * ROWS);
      const col = Math.floor(Math.random() * COLS);
      triggerGlow(row, col);
    }, 700);
    return () => clearInterval(interval);
  }, [triggerGlow]);

  return (
    <div className={cn("absolute inset-0 pointer-events-none overflow-hidden", className)}>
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
          const color = glowing[key];

          return (
            <div
              key={key}
              className="border border-white/[0.03] transition-all duration-500 ease-out"
              style={
                color
                  ? {
                      background: `${color}18`,
                      borderColor: `${color}35`,
                      boxShadow: `0 0 10px ${color}20, inset 0 0 6px ${color}10`,
                    }
                  : {}
              }
              onMouseEnter={() => triggerGlow(row, col)}
            />
          );
        })}
      </div>
    </div>
  );
}
