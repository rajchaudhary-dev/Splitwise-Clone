'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Save } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const UPI_REGEX = /^[\w.\-]+@[\w.\-]+$/;

export default function SettingsPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [nameError, setNameError] = useState('');
  const [upiError, setUpiError] = useState('');
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        if (active) {
          setError('Supabase is not configured.');
          setLoading(false);
        }
        return;
      }

      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();

      if (!active) return;
      if (userErr || !user) {
        router.replace('/login?next=/settings');
        return;
      }

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('full_name, email, upi_id')
        .eq('id', user.id)
        .single();

      if (!active) return;
      if (profErr) {
        setError(profErr.message);
      } else if (profile) {
        setFullName(profile.full_name);
        setEmail(profile.email);
        setUpiId(profile.upi_id ?? '');
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setNameError('');
    setUpiError('');
    setError('');
    setSavedMsg('');

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setNameError('Name cannot be empty.');
      return;
    }

    const trimmedUpi = upiId.trim();
    if (trimmedUpi && !UPI_REGEX.test(trimmedUpi)) {
      setUpiError('Enter a valid UPI ID (e.g. name@okicici).');
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/login?next=/settings');
        return;
      }

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          upi_id: trimmedUpi || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (updateErr) {
        setError(updateErr.message);
        return;
      }

      setSavedMsg('Profile saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogOut = async () => {
    if (signingOut) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-xl space-y-6">
        <div>
          <h1 className="font-display font-normal text-4xl sm:text-5xl tracking-tight text-text leading-none">
            Settings
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Update your display name, optional UPI ID, or sign out.
          </p>
        </div>

        {loading ? (
          <div className="h-56 rounded-md border border-border bg-surface animate-pulse" />
        ) : (
          <form
            onSubmit={handleSave}
            noValidate
            className="p-5 rounded-md border border-border bg-surface shadow-card space-y-4"
          >
            <Input
              label="Full name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (nameError) setNameError('');
                if (savedMsg) setSavedMsg('');
              }}
              error={nameError}
              required
            />
            <Input label="Email" type="email" value={email} disabled hint="Used to sign in." />
            <Input
              label="UPI ID (optional)"
              placeholder="name@okicici"
              value={upiId}
              onChange={(e) => {
                setUpiId(e.target.value);
                if (upiError) setUpiError('');
                if (savedMsg) setSavedMsg('');
              }}
              error={upiError}
              hint="Visible only to people who share a group with you."
            />

            {error && (
              <p role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">
                {error}
              </p>
            )}
            {savedMsg && (
              <p
                role="status"
                className="text-sm text-success bg-success-surface rounded-sm px-3 py-2"
              >
                {savedMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="submit" loading={saving}>
                <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
                Save profile
              </Button>
              <Button type="button" variant="ghost" size="sm" loading={signingOut} onClick={handleLogOut}>
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                Log out
              </Button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
