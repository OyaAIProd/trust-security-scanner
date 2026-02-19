"use client";

import { cn } from "@/lib/utils";
import React from "react";

export function BackgroundGradient({
  children,
  className,
  containerClassName,
}: {
  children?: React.ReactNode;
  className?: string;
  containerClassName?: string;
}) {
  return (
    <div className={cn("relative p-[1px] group/card", containerClassName)}>
      {/* Animated gradient border - subtle, thin */}
      <div
        className="absolute -inset-[1px] rounded-2xl opacity-0 group-hover/card:opacity-100 transition-opacity duration-500"
        style={{
          background:
            "conic-gradient(from 180deg at 50% 50%, #00f3ff 0deg, #0891b2 90deg, transparent 180deg, #00d4e0 270deg, #00f3ff 360deg)",
          filter: "blur(1px)",
        }}
      />
      {/* Static subtle border always visible */}
      <div
        className="absolute -inset-[1px] rounded-2xl opacity-30"
        style={{
          background:
            "linear-gradient(135deg, rgba(0,243,255,0.3) 0%, transparent 50%, rgba(0,212,224,0.2) 100%)",
        }}
      />
      {/* Content */}
      <div className={cn("relative", className)}>{children}</div>
    </div>
  );
}
