import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authEnabled, supabaseServer } from "./supabase";

/** The shared, read-only demo account. Override with DEMO_USER_ID if your demo user has another id. */
export const DEMO_USER = process.env.DEMO_USER_ID || "00000000-0000-0000-0000-000000000001";
export const DEMO_COOKIE = "mh_demo";

export type Viewer = {
  userId: string;
  /** local: no Supabase configured (Docker/CI), everyone is the demo user and can write.
   *  user:  signed in with Supabase.
   *  demo:  "Try the demo" visitor, read-only. */
  mode: "local" | "user" | "demo";
  email: string | null;
  canWrite: boolean;
};

export async function getViewer(): Promise<Viewer | null> {
  if (!authEnabled()) return { userId: DEMO_USER, mode: "local", email: null, canWrite: true };

  const supabase = await supabaseServer();
  // getUser() checks the token with Supabase; never trust getSession() on the server.
  const { data } = await supabase.auth.getUser();
  if (data.user) return { userId: data.user.id, mode: "user", email: data.user.email ?? null, canWrite: true };

  const store = await cookies();
  if (store.get(DEMO_COOKIE)?.value === "1") return { userId: DEMO_USER, mode: "demo", email: null, canWrite: false };
  return null;
}

/**
 * For API routes: returns the viewer, or an error response to send back.
 *   const auth = await authorize({ write: true });
 *   if ("error" in auth) return auth.error;
 */
export async function authorize({ write }: { write: boolean }): Promise<{ viewer: Viewer } | { error: NextResponse }> {
  const viewer = await getViewer();
  if (!viewer) return { error: NextResponse.json({ error: "Sign in to continue." }, { status: 401 }) };
  if (write && !viewer.canWrite) {
    return { error: NextResponse.json({ error: "The demo is read-only. Sign in to keep your own journal." }, { status: 403 }) };
  }
  return { viewer };
}
