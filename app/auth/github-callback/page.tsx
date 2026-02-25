"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

/**
 * GitHub OAuth callback page.
 * Opened as a popup — sends the code back to the parent window and closes.
 */
export default function GitHubCallbackPage() {
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (window.opener) {
      window.opener.postMessage(
        { type: "github-oauth-callback", code, state, error },
        window.location.origin
      );
      // Close after a short delay to ensure message is sent
      setTimeout(() => window.close(), 500);
    }
  }, [searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <p className="text-muted-foreground text-sm">Connecting to GitHub...</p>
    </div>
  );
}
