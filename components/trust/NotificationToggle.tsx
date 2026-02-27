"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Bell, BellRing, BellOff } from "lucide-react";
import { createClient } from "@/lib/supabase";

type PermissionState = "default" | "granted" | "denied";

const STORAGE_KEY = "trust-notifications-enabled";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";
const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_KEY ||
  "BK7MUPZL_rNyhIzhuFRh4oox7zEKJqSqvEwV7kFMhyx_Jry6wK-UoRzKuPpMd4Cy3q3LLuvdwhYk92FGOzemQpg";

/** Convert a URL-safe base64 VAPID key to a Uint8Array for pushManager.subscribe */
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/** Get Supabase access token if user is logged in */
async function getAuthToken(): Promise<string | null> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

/** Send push subscription to backend (with auth if available) */
async function sendSubscriptionToBackend(subscription: PushSubscription): Promise<void> {
  const keys = subscription.toJSON().keys;
  const token = await getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  await fetch(`${API_URL}/api/push/subscribe`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      keys: {
        p256dh: keys?.p256dh || "",
        auth: keys?.auth || "",
      },
    }),
  });
}

/** Remove push subscription from backend */
async function removeSubscriptionFromBackend(endpoint: string): Promise<void> {
  await fetch(`${API_URL}/api/push/subscribe`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  });
}

export function useNotifications() {
  const [permission, setPermission] = useState<PermissionState>("default");
  const [enabled, setEnabled] = useState(false);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);

  // On mount: check support, register SW, sync permission state
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

    // Sync permission state from Notification API
    if ("Notification" in window) {
      setPermission(Notification.permission as PermissionState);
    }

    // Listen for permission changes in real-time (e.g. user changes in Chrome settings)
    // Only use the onchange listener — do NOT override initial state from Notification.permission
    if ("permissions" in navigator) {
      navigator.permissions.query({ name: "notifications" }).then((perm) => {
        perm.addEventListener("change", () => {
          const state = perm.state === "prompt" ? "default" : perm.state;
          setPermission(state as PermissionState);
        });
      }).catch(() => {});
    }

    // Read localStorage toggle state
    const storedEnabled = localStorage.getItem(STORAGE_KEY) === "true";

    // Register service worker and check existing subscription
    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        swRegistrationRef.current = registration;

        return registration.pushManager.getSubscription();
      })
      .then((existingSubscription) => {
        if (existingSubscription && storedEnabled) {
          setEnabled(true);
          // Re-sync subscription with backend to ensure user_id is linked
          sendSubscriptionToBackend(existingSubscription).catch(() => {});
        } else if (!existingSubscription && storedEnabled) {
          // localStorage says enabled, but no subscription exists (user cleared data, etc.)
          // Reset localStorage to match reality
          localStorage.setItem(STORAGE_KEY, "false");
          setEnabled(false);
        } else {
          setEnabled(false);
        }
      })
      .catch((err) => {
        console.warn("Service worker registration failed:", err);
      });
  }, []);

  const requestPermission = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

    const registration = swRegistrationRef.current;
    if (!registration) return;

    // Re-read current permission (may have changed via browser settings)
    const currentPermission = Notification.permission;
    setPermission(currentPermission as PermissionState);

    // If already granted, toggle on/off
    if (currentPermission === "granted") {
      if (enabled) {
        // Disable: unsubscribe from push
        setEnabled(false);
        localStorage.setItem(STORAGE_KEY, "false");
        try {
          const subscription = await registration.pushManager.getSubscription();
          if (subscription) {
            const endpoint = subscription.endpoint;
            await subscription.unsubscribe();
            removeSubscriptionFromBackend(endpoint).catch(() => {});
          }
        } catch (err) {
          console.warn("Failed to unsubscribe:", err);
        }
        return;
      }

      // Enable: subscribe to push
      try {
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
        setEnabled(true);
        localStorage.setItem(STORAGE_KEY, "true");
        sendSubscriptionToBackend(subscription).catch(() => {});
      } catch (err) {
        console.warn("Failed to subscribe to push:", err);
      }
      return;
    }

    // First time or re-request after denied: ask for permission
    const result = await Notification.requestPermission();
    setPermission(result as PermissionState);

    if (result === "granted") {
      try {
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
        setEnabled(true);
        localStorage.setItem(STORAGE_KEY, "true");
        sendSubscriptionToBackend(subscription).catch(() => {});
      } catch (err) {
        console.warn("Failed to subscribe to push after permission grant:", err);
      }
    }
  }, [enabled]);

  return { permission, enabled, requestPermission };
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
        onClick={onToggle}
        aria-label={
          isDenied
            ? "Re-request notification permission"
            : isActive
              ? "Disable scan notifications"
              : "Enable scan notifications"
        }
        className={`relative p-2 rounded-lg transition-all duration-200 min-h-[40px] min-w-[40px] flex items-center justify-center border ${
          isDenied
            ? "text-red-400/60 border-red-400/20 hover:text-red-400 hover:border-red-400/40"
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
