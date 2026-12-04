import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { DEMO_COOKIE } from "@/lib/auth";
import { siteOrigin } from "@/lib/site";

/** "Try the demo": read-only access to the shared demo account. */
export async function POST(request: Request) {
  (await cookies()).set(DEMO_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: siteOrigin(request).startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return NextResponse.redirect(`${siteOrigin(request)}/`, 303);
}
