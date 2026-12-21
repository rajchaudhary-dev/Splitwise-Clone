'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next');
  const nextPath =
    nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/dashboard';

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setEmailError('');
    setPasswordError('');
    setFormError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setEmailError('Enter a valid email address.');
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFormError('Supabase is not configured.');
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });
        if (error) {
          setFormError(error.message);
          return;
        }
        setResetSent(true);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setPasswordError('Enter your password.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        setFormError(error.message);
        return;
      }
      router.push(nextPath);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface border border-border rounded-md shadow-card p-6 sm:p-8 space-y-6 animate-rise">
        <div className="space-y-2">
          <BrandMark href="/" />
          <h1 className="font-display font-normal text-4xl tracking-tight text-text leading-none pt-2">
            {mode === 'login' ? 'Log in' : 'Reset password'}
          </h1>
          <p className="text-sm text-text-muted">
            {mode === 'login'
              ? 'Sign in with your email and password.'
              : 'Enter your email and we will send a password reset link.'}
          </p>
        </div>

        {resetSent ? (
          <div className="space-y-4">
            <p
              role="status"
              className="text-sm text-success bg-success-surface rounded-sm px-3 py-2.5"
            >
              Reset link sent to <strong className="font-semibold">{email.trim()}</strong>. Check
              your inbox.
            </p>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setResetSent(false);
                setMode('login');
              }}
            >
              Back to log in
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError('');
              }}
              error={emailError}
              required
            />

            {mode === 'login' && (
              <div className="space-y-1.5">
                <Input
                  label="Password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  error={passwordError}
                  required
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError('');
                      setPasswordError('');
                      setMode('forgot');
                    }}
                    className="text-xs font-medium text-accent-ink hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
            )}

            {formError && (
              <p
                role="alert"
                className="text-sm text-danger bg-danger-surface border border-danger/20 rounded-sm px-3 py-2"
              >
                {formError}
              </p>
            )}

            <Button type="submit" loading={loading} className="w-full">
              {mode === 'login' ? 'Log in' : 'Send reset link'}
            </Button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setMode('login');
                }}
                className="w-full text-center text-xs font-medium text-text-muted hover:text-text py-1"
              >
                Back to log in
              </button>
            )}
          </form>
        )}

        <p className="text-sm text-text-muted text-center">
          New to EvenTab?{' '}
          <Link
            href={nextPath !== '/dashboard' ? `/signup?next=${encodeURIComponent(nextPath)}` : '/signup'}
            className="font-semibold text-accent-ink hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-bg flex items-center justify-center p-4">
          <div className="w-full max-w-md h-80 bg-surface border border-border rounded-md animate-pulse" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
