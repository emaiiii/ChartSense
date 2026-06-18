'use client';

// Login page (spec §4) — magic-link email auth, the simplest acceptable flow.
// Enter an email -> signInWithOtp sends a magic link -> user clicks it to return
// signed in. Gracefully handles the no-Supabase-config case (the whole app can
// run anonymously, so this page just explains that accounts are disabled).

import { useState } from 'react';
import Link from 'next/link';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabaseClient';

type State = 'idle' | 'sending' | 'sent' | 'error';

export default function LoginPage() {
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<State>('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return; // config guard — UI below already explains this case.
    setState('sending');
    setMessage(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Return to the app after the user clicks the magic link.
        emailRedirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/practice` : undefined,
      },
    });
    if (error) {
      setState('error');
      setMessage(error.message);
    } else {
      setState('sent');
    }
  }

  if (!configured) {
    return (
      <div className="login">
        <h2>Sign in</h2>
        <p style={{ color: 'var(--text-dim)' }}>
          Accounts are disabled in this environment (Supabase isn&apos;t configured).
          You can still <Link href="/practice">play as a guest</Link> — your streak
          is kept for this session only.
        </p>
      </div>
    );
  }

  if (state === 'sent') {
    return (
      <div className="login">
        <h2>Check your email</h2>
        <p style={{ color: 'var(--text-dim)' }}>
          We sent a magic sign-in link to <strong>{email}</strong>. Open it on this
          device to finish signing in. You can close this tab.
        </p>
      </div>
    );
  }

  return (
    <div className="login">
      <h2>Sign in</h2>
      <p style={{ color: 'var(--text-dim)', fontSize: 14 }}>
        Enter your email and we&apos;ll send you a magic link — no password needed.
        Your streak and accuracy will persist across devices.
      </p>
      <form onSubmit={handleSubmit} className="login-form">
        <input
          type="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={state === 'sending'}
          className="login-input"
          aria-label="Email address"
        />
        <button type="submit" className="login-btn" disabled={state === 'sending' || !email}>
          {state === 'sending' ? 'Sending…' : 'Send magic link'}
        </button>
      </form>
      {state === 'error' && message && (
        <p role="alert" style={{ color: 'var(--danger, #c0392b)' }}>
          {message}
        </p>
      )}
      <p style={{ marginTop: 16, fontSize: 13 }}>
        <Link href="/practice">Skip — play as guest</Link>
      </p>
    </div>
  );
}
