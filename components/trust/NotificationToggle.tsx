"use client";

import { useState, useEffect, useCallback } from "react";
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

  if (typeof window !== "undefined" && !("Notification" in window)) return null;

  const isDenied = permission === "denied";
  const isActive = enabled && permission === "granted";

  const label = isDenied
    ? "Notifications blocked"
    : isActive
      ? "Notifications on"
      : "Enable notifications";

  const Icon = isDenied ? BellOff : isActive ? BellRing : Bell;

  return (
    <div className="relative">
      <button
        onClick={isDenied ? undefined : onToggle}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        aria-label={label}
        className={`p-2 rounded-lg transition-all duration-200 min-h-[44px] min-w-[44px] flex items-center justify-center ${
          isDenied
            ? "text-red-400/60 cursor-not-allowed"
            : isActive
              ? "text-neon-cyan bg-neon-cyan/10 shadow-[0_0_12px_rgba(0,243,255,0.15)]"
              : "text-muted-foreground hover:text-foreground hover:bg-white/5"
        }`}
      >
        <Icon className="w-4 h-4" />
      </button>
      {showTooltip && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 px-2 py-1 rounded-md bg-card border border-white/10 text-xs text-muted-foreground whitespace-nowrap z-50">
          {label}
        </div>
      )}
    </div>
  );
}
