import { NextResponse } from "next/server";
import { authEnabled, supabaseServer } from "@/lib/supabase";
import { siteOrigin } from "@/lib/site";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sends a magic sign-in link. The browser posts a plain form here, no client JS needed. */
export async function POST(request: Request) {
  const origin = siteOrigin(request);
  const back = (q: string) => NextResponse.redirect(`${origin}/login?${q}`, 303);
  if (!authEnabled()) return NextResponse.redirect(`${origin}/`, 303);

  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return back("error=email");

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: true },
  });
  if (error) {
    console.error("signInWithOtp failed:", error.message);
    return back(error.status === 429 ? "error=rate" : "error=send");
  }
  return back("sent=1");
}
