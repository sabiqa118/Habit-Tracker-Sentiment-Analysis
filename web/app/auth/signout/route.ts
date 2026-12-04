import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { DEMO_COOKIE } from "@/lib/auth";
import { authEnabled, supabaseServer } from "@/lib/supabase";
import { siteOrigin } from "@/lib/site";

export async function POST(request: Request) {
  if (authEnabled()) await (await supabaseServer()).auth.signOut();
  (await cookies()).delete(DEMO_COOKIE);
  return NextResponse.redirect(`${siteOrigin(request)}/login`, 303);
}
