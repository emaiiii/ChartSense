'use client';

// AuthStatus — small header control (spec §4: accounts via Supabase auth).
// - Supabase NOT configured  -> a quiet "Play as guest" hint (no auth UI).
// - Configured + signed out   -> "Sign in" link to /login.
// - Configured + signed in     -> user email + "Sign out".
// It subscribes to auth state so it updates immediately after magic-link login
// or sign-out without a page reload.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabaseClient';

export default function AuthStatus() {
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setReady(true);
      return;
    }
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) {
        setEmail(data.user?.email ?? null);
        setReady(true);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    const supabase = getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    setEmail(null);
  }

  if (!configured) {
    return <span className="auth-status auth-guest">Play as guest</span>;
  }
  if (!ready) {
    return <span className="auth-status" />;
  }
  if (email) {
    return (
      <span className="auth-status">
        <span className="auth-email">{email}</span>
        <button type="button" className="auth-btn" onClick={() => void handleSignOut()}>
          Sign out
        </button>
      </span>
    );
  }
  return (
    <span className="auth-status">
      <Link href="/login" className="auth-btn">
        Sign in
      </Link>
    </span>
  );
}
