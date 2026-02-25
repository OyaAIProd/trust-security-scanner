"use client";

import { useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function GitHubCallbackHandler() {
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
      setTimeout(() => window.close(), 500);
    }
  }, [searchParams]);

  return <p className="text-muted-foreground text-sm">Connecting to GitHub...</p>;
}

export default function GitHubCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading...</p>}>
        <GitHubCallbackHandler />
      </Suspense>
    </div>
  );
}
