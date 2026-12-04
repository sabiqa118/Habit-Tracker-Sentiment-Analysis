import { NextResponse } from "next/server";
import { authEnabled, supabaseServer } from "@/lib/supabase";
import { DEMO_COOKIE } from "@/lib/auth";
import { siteOrigin } from "@/lib/site";
import { cookies } from "next/headers";

/** The magic link lands here with a one-time code, which we swap for a session cookie. */
export async function GET(request: Request) {
  const origin = siteOrigin(request);
  const code = new URL(request.url).searchParams.get("code");
  if (!authEnabled() || !code) return NextResponse.redirect(`${origin}/login?error=link`);

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("exchangeCodeForSession failed:", error.message);
    return NextResponse.redirect(`${origin}/login?error=link`);
  }
  (await cookies()).delete(DEMO_COOKIE);
  return NextResponse.redirect(`${origin}/`);
}
