"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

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
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);

  function getSupabase() {
    if (!supabaseRef.current) supabaseRef.current = createClient();
    return supabaseRef.current;
  }

  useEffect(() => {
    const supabase = getSupabase();

    async function fetchUserPlan(userId: string) {
      const { data } = await supabase
        .from("users")
        .select("plan, first_scan_used")
        .eq("id", userId)
        .single();
      return data;
    }

    async function handleSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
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
    }

    handleSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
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
