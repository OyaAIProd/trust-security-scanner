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

    async function handleSession() {
      // Use getUser() first to validate/refresh the JWT, then getSession()
      // for the access token. getSession() alone may return null if the
      // token expired during a long-running scan (no middleware refresh).
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setState({ plan: null, firstScanUsed: false, loading: false, user: null, accessToken: null });
        return;
      }
      const { data: { session } } = await supabase.auth.getSession();
      const userData = await fetchUserPlan(user.id);
      setState({
        plan: (userData?.plan ?? "free") as "free" | "pro",
        firstScanUsed: userData?.first_scan_used ?? false,
        loading: false,
        user: user,
        accessToken: session?.access_token ?? null,
      });
    }

    handleSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event: string, session: Session | null) => {
      if (!session?.user) {
        setState({ plan: null, firstScanUsed: false, loading: false, user: null, accessToken: null });
        return;
      }
      const userData = await fetchUserPlan(session.user.id);
      setState({
        plan: (userData?.plan ?? "free") as "free" | "pro",
        firstScanUsed: userData?.first_scan_used ?? false,
        loading: false,
        user: session.user,
        accessToken: session.access_token,
      });
    });

    return () => subscription.unsubscribe();
  }, []);

  return state;
}
