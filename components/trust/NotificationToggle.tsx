"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Bell, BellRing, BellOff } from "lucide-react";

type PermissionState = "default" | "granted" | "denied";

const STORAGE_KEY = "trust-notifications-enabled";

export function useNotifications() {
  const [permission, setPermission] = useState<PermissionState>("default");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    setPermission(Notification.permission as PermissionState);
    setEnabled(localStorage.getItem(STORAGE_KEY) === "true");
  }, []);

  const requestPermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      const next = !enabled;
      setEnabled(next);
      localStorage.setItem(STORAGE_KEY, String(next));
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result as PermissionState);
    if (result === "granted") {
      setEnabled(true);
      localStorage.setItem(STORAGE_KEY, "true");
    }
  }, [enabled]);

  const sendNotification = useCallback(
    (title: string, options?: NotificationOptions) => {
      if (
        typeof window === "undefined" ||
        !("Notification" in window) ||
        !enabled ||
        Notification.permission !== "granted"
      )
        return;
      if (document.visibilityState !== "hidden") return;
      const n = new Notification(title, {
        icon: "/icon.svg",
        badge: "/icon.svg",
        ...options,
      });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    },
    [enabled]
  );

  return { permission, enabled, requestPermission, sendNotification };
}

interface NotificationToggleProps {
  permission: PermissionState;
  enabled: boolean;
  onToggle: () => void;
}

export function NotificationToggle({
  permission,
  enabled,
  onToggle,
}: NotificationToggleProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const hideTimeout = useRef<NodeJS.Timeout>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close tooltip on outside click (mobile)
  useEffect(() => {
    if (!showTooltip) return;
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowTooltip(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showTooltip]);

  if (typeof window !== "undefined" && !("Notification" in window)) return null;

  const isDenied = permission === "denied";
  const isActive = enabled && permission === "granted";

  const Icon = isDenied ? BellOff : isActive ? BellRing : Bell;

  const handleMouseEnter = () => {
    clearTimeout(hideTimeout.current);
    setShowTooltip(true);
  };

  const handleMouseLeave = () => {
    hideTimeout.current = setTimeout(() => setShowTooltip(false), 150);
  };

  return (
    <div
      className="relative"
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        onClick={isDenied ? undefined : onToggle}
        aria-label={
          isDenied
            ? "Notifications blocked by browser"
            : isActive
              ? "Disable scan notifications"
              : "Enable scan notifications"
        }
        className={`relative p-2 rounded-lg transition-all duration-200 min-h-[40px] min-w-[40px] flex items-center justify-center border ${
          isDenied
            ? "text-red-400/60 border-red-400/20 cursor-not-allowed"
            : isActive
              ? "text-neon-cyan border-neon-cyan/40 bg-neon-cyan/10"
              : "text-white/70 border-white/15 hover:text-white hover:border-white/30 hover:bg-white/5"
        }`}
      >
        <Icon className="w-[18px] h-[18px]" />
        {isActive && (
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-neon-cyan rounded-full" />
        )}
      </button>

      {/* Hover tooltip */}
      {showTooltip && (
        <div
          className="absolute top-full right-0 mt-2 w-64 p-3 rounded-xl bg-card/95 backdrop-blur-md border border-white/10 shadow-xl z-50"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <p className="text-xs font-medium text-foreground mb-1.5">
            {isActive ? "Notifications enabled" : isDenied ? "Notifications blocked" : "Scan notifications"}
          </p>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {isDenied
              ? "Notifications are blocked. Allow them in your browser settings for this site."
              : "Get a desktop alert when your scan finishes while you\u2019re in another tab. Desktop browsers only."}
          </p>
        </div>
      )}
    </div>
  );
}
