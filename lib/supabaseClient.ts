// lib/supabaseClient.ts
// Supabase access for the app. CRITICAL: the app must run fully anonymously when
// no Supabase env is set (spec §4 allows the simplest path). So every entry point
// here guards for missing env and returns null instead of throwing — callers
// treat a null client as "anonymous mode".

import { createBrowserClient, createServerClient as createSsrServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * True only when BOTH public env vars are present and non-empty. The whole
 * accounts/persistence layer is gated on this — when false the app behaves as a
 * pure anonymous client with no Supabase calls.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(URL && ANON_KEY);
}

/**
 * Browser client (client components). Returns null when Supabase isn't
 * configured so callers can cleanly fall back to anonymous behavior instead of
 * crashing. Memoized so repeated calls share one client per page load.
 */
let browserClient: SupabaseClient | null = null;
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (browserClient) return browserClient;
  // URL/ANON_KEY are non-null here (isSupabaseConfigured checked them).
  browserClient = createBrowserClient(URL as string, ANON_KEY as string);
  return browserClient;
}

// Minimal cookie-store shape we need from Next's `cookies()` (sync or async).
// We avoid importing next/headers types here so this module stays import-light.
export interface CookieStore {
  getAll(): { name: string; value: string }[];
  set?(name: string, value: string, options?: Record<string, unknown>): void;
}

/**
 * Server client for route handlers (reads the auth session from cookies).
 * Returns null when Supabase isn't configured. Cookie writes are best-effort:
 * inside a Route Handler `set` may be unavailable, which is fine — we only need
 * to READ the session to attribute an attempt to a user.
 */
export function createServerClient(cookieStore: CookieStore): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  return createSsrServerClient(URL as string, ANON_KEY as string, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: unknown }[]) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set?.(name, value, options as Record<string, unknown>);
          }
        } catch {
          // Route Handler context may forbid cookie writes — non-fatal for reads.
        }
      },
    },
  });
}
