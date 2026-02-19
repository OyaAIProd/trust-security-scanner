"use client";

import { cn } from "@/lib/utils";
import React, { useEffect, useState } from "react";

export function BackgroundGradient({
  children,
  className,
  containerClassName,
}: {
  children?: React.ReactNode;
  className?: string;
  containerClassName?: string;
}) {
  const [angle, setAngle] = useState(0);

  // Slow continuous rotation of the conic gradient
  useEffect(() => {
    let frame: number;
    let start: number | null = null;

    const animate = (timestamp: number) => {
      if (!start) start = timestamp;
      const elapsed = (timestamp - start) / 1000;
      setAngle((elapsed * 30) % 360);
      frame = requestAnimationFrame(animate);
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className={cn("relative group/card", containerClassName)}
    >
      {/* Animated rotating gradient border */}
      <div
        className="absolute -inset-[1px] rounded-2xl opacity-30 group-hover/card:opacity-70 transition-opacity duration-500 pointer-events-none"
        style={{
          background: `conic-gradient(from ${angle}deg at 50% 50%, #00f3ff 0deg, #0891b2 90deg, transparent 180deg, #00d4e0 270deg, #00f3ff 360deg)`,
          filter: "blur(1.5px)",
        }}
      />
      {/* Content */}
      <div className={cn("relative", className)}>{children}</div>
    </div>
  );
}
