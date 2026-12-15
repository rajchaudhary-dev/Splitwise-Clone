'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { useStore } from '@/lib/store';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function LoginPage() {
  const router = useRouter();
  const { logIn } = useStore();
  const [email, setEmail] = useState('alex@example.com');
  const [password, setPassword] = useState('demo1234');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase && email.trim() !== 'alex@example.com') {
        const { error: authErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authErr) {
          setError(authErr.message);
          return;
        }
        await fetch('/api/auth/claim-invites', { method: 'POST' }).catch(() => null);
        router.push('/dashboard');
        return;
      }

      const res = logIn(email);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    const supabase = createSupabaseBrowserClient();
    if (supabase && email.trim()) {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/account/settings`,
      });
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
    }
    setResetSent(true);
  };

  const handleGoogleLogin = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured for OAuth in this environment.');
      return;
    }
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-bg border border-border rounded-lg shadow-card p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <Link href="/" className="text-lg font-bold text-accent">
            SquareUp
          </Link>
          <h1 className="text-xl font-bold text-text">Welcome back</h1>
          <p className="text-sm text-text-muted">
            Sign in with <span className="font-mono">alex@example.com</span> for the demo workspace, or use your registered account.
          </p>
        </div>

        <Button variant="secondary" className="w-full" onClick={handleGoogleLogin}>
          Continue with Google
        </Button>

        <div className="relative flex items-center justify-center">
          <span className="border-t border-border w-full" />
          <span className="bg-bg px-3 text-xs text-text-muted uppercase">or</span>
          <span className="border-t border-border w-full" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <p className="text-xs text-danger bg-danger-surface p-2.5 rounded-sm" role="alert">
              {error}
            </p>
          )}
          {resetSent && (
            <p className="text-xs text-success bg-success-surface p-2.5 rounded-sm" role="status">
              Password reset link sent if an account exists for {email}.
            </p>
          )}

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Log in
          </Button>
        </form>

        <div className="flex items-center justify-between text-xs text-text-muted">
          <button
            type="button"
            onClick={handlePasswordReset}
            className="hover:underline text-accent"
          >
            Forgot password?
          </button>
          <Link href="/signup" className="text-accent font-semibold hover:underline">
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
}
