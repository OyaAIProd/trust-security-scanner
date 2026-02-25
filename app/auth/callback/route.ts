import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  // Read redirect target: prefer query param, fall back to cookie
  let next = searchParams.get("next") ?? "/";

  if (code) {
    const cookieStore = await cookies();

    // Check cookie for redirect path (set by AuthButton before OAuth)
    const redirectCookie = cookieStore.get("auth_redirect");
    if (redirectCookie?.value) {
      next = decodeURIComponent(redirectCookie.value);
    }

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {
              // Server component context — ignore
            }
          },
        },
      }
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Clear the redirect cookie
      const response = NextResponse.redirect(`${origin}${next}`);
      response.cookies.set("auth_redirect", "", { path: "/", maxAge: 0 });
      return response;
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth_failed`);
}
