"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase";
import type { User, Session } from "@supabase/supabase-js";

export interface SubscriptionState {
  plan: "free" | "pro" | null; // null = not logged in
  firstScanUsed: boolean;
  loading: boolean;
  user: User | null;
  accessToken: string | null; // Supabase JWT for API auth
}

/** getUser() with a timeout — prevents infinite hang if initializePromise never resolves */
async function getUserWithTimeout(supabase: ReturnType<typeof createClient>, ms = 10000) {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("getUser timeout")), ms)
  );
  return Promise.race([supabase.auth.getUser(), timeout]);
}

export function useSubscription(): SubscriptionState {
  const [state, setState] = useState<SubscriptionState>({
    plan: null,
    firstScanUsed: false,
    loading: true,
    user: null,
    accessToken: null,
  });

  useEffect(() => {
    const supabase = createClient(); // singleton — no ref needed

    async function fetchUserPlan(userId: string) {
      const { data } = await supabase
        .from("users")
        .select("plan, first_scan_used")
        .eq("id", userId)
        .single();
      return data;
    }

    async function resolveState(user: User, accessToken: string | null) {
      const userData = await fetchUserPlan(user.id);
      setState({
        plan: (userData?.plan ?? "free") as "free" | "pro",
        firstScanUsed: userData?.first_scan_used ?? false,
        loading: false,
        user,
        accessToken,
      });
    }

    async function handleSession() {
      try {
        const { data: { user }, error: userError } = await getUserWithTimeout(supabase);
        if (userError || !user) {
          setState({ plan: null, firstScanUsed: false, loading: false, user: null, accessToken: null });
          return;
        }
        const { data: { session } } = await supabase.auth.getSession();
        await resolveState(user, session?.access_token ?? null);
      } catch (err) {
        console.error("[useSubscription] handleSession error:", err);
        setState({ plan: null, firstScanUsed: false, loading: false, user: null, accessToken: null });
      }
    }

    handleSession();

    // IMPORTANT: onAuthStateChange callback runs INSIDE the auth lock.
    // Keep it synchronous — schedule async work outside the lock to avoid
    // holding the lock during DB queries (which can cause lock-acquire
    // timeouts for other auth operations like getUser).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
      if (!session?.user) {
        setState({ plan: null, firstScanUsed: false, loading: false, user: null, accessToken: null });
        return;
      }
      // Schedule plan fetch outside the lock
      const user = session.user;
      const accessToken = session.access_token;
      queueMicrotask(() => {
        resolveState(user, accessToken).catch((err) => {
          console.error("[useSubscription] onAuthStateChange resolveState error:", err);
        });
      });
    });

    return () => subscription.unsubscribe();
  }, []);

  return state;
}
