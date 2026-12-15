'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SUPPORTED_CURRENCIES } from '@/lib/ledger';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { useStore } from '@/lib/store';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function SignUpPage() {
  const router = useRouter();
  const { signUp, pushToast } = useStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('USD');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        const { data, error: authErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { first_name: firstName.trim(), last_name: lastName.trim(), default_currency: defaultCurrency },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (authErr) {
          setError(authErr.message);
          return;
        }
        if (data.session) {
          await fetch('/api/auth/claim-invites', { method: 'POST' }).catch(() => null);
        }
      }

      const res = signUp({ firstName, lastName, email, defaultCurrency });
      if (!res.ok) {
        setError(res.error);
        return;
      }

      pushToast({
        variant: 'success',
        message:
          res.claimedCount > 0
            ? `Welcome! Claimed ${res.claimedCount} existing group invite(s).`
            : 'Account created. Welcome to SquareUp!',
      });
      router.push('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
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
          <h1 className="text-xl font-bold text-text">Create your account</h1>
          <p className="text-sm text-text-muted">Start splitting expenses in under a minute.</p>
        </div>

        <Button variant="secondary" className="w-full" onClick={handleGoogleSignUp}>
          Continue with Google
        </Button>

        <div className="relative flex items-center justify-center">
          <span className="border-t border-border w-full" />
          <span className="bg-bg px-3 text-xs text-text-muted uppercase">or</span>
          <span className="border-t border-border w-full" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="First name"
              placeholder="Alex"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
            />
            <Input
              label="Last name"
              placeholder="Rivera"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>

          <Input
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <Input
            label="Password"
            type="password"
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="signup-currency" className="text-sm font-medium text-text">
              Default currency
            </label>
            <select
              id="signup-currency"
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="h-10 px-3 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p className="text-xs text-danger bg-danger-surface p-2.5 rounded-sm" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            Sign up
          </Button>
        </form>

        <p className="text-xs text-center text-text-muted">
          Already have an account?{' '}
          <Link href="/login" className="text-accent font-semibold hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
