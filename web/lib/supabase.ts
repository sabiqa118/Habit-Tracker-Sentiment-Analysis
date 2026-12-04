import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Read at request time (not NEXT_PUBLIC_*), so one Docker image works with or without Supabase.
export function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  // Publishable key (sb_publishable_...). The legacy anon key still works but is deprecated.
  const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}

export const authEnabled = () => supabaseConfig() !== null;

/** Supabase client for route handlers and server components. Create one per request. */
export async function supabaseServer() {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error("Supabase is not configured (SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY)");
  const store = await cookies();
  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server components can't set cookies; middleware refreshes the session instead.
        }
      },
    },
  });
}
