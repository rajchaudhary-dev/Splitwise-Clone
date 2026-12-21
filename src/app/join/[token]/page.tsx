'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Users } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui/Button';

interface InvitePreview {
  valid: boolean;
  reason?: 'not_found' | 'revoked' | 'expired';
  group_id?: string;
  group_name?: string;
  member_count?: number;
  already_member?: boolean;
}

export default function JoinInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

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

      const [userRes, previewRes] = await Promise.all([
        supabase.auth.getUser(),
        supabase.rpc('get_invite_preview', { p_token: token }),
      ]);

      if (!active) return;
      setSignedIn(Boolean(userRes.data.user));
      if (previewRes.error) {
        setError(previewRes.error.message);
      } else {
        setPreview(previewRes.data as InvitePreview);
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  const handleJoin = async () => {
    if (joining) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setError('');
    setJoining(true);
    try {
      const { data: groupId, error: joinErr } = await supabase.rpc('join_group_by_invite', {
        p_token: token,
      });
      if (joinErr) {
        setError(joinErr.message);
        return;
      }
      router.push(`/groups/${groupId}`);
      router.refresh();
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface border border-border rounded-lg shadow-card p-6 sm:p-8 space-y-6">
        <BrandMark href="/" />

        {loading ? (
          <div className="h-36 rounded-md bg-surface animate-pulse" />
        ) : error ? (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">
              {error}
            </p>
            <Link href="/dashboard" className="text-sm font-semibold text-accent hover:underline">
              Go to dashboard
            </Link>
          </div>
        ) : !preview?.valid ? (
          <div className="space-y-3">
            <h1 className="text-xl font-bold text-text">Invite link unavailable</h1>
            <p className="text-sm text-text-muted">
              {preview?.reason === 'expired'
                ? 'This invite link has expired. Ask a group member for a new link.'
                : preview?.reason === 'revoked'
                ? 'This invite link was revoked by a group member.'
                : 'This invite link is invalid.'}
            </p>
            <Link href="/" className="inline-block text-sm font-semibold text-accent hover:underline">
              Return home
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-md bg-surface-subtle text-accent flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-display font-normal text-3xl sm:text-4xl tracking-tight text-text leading-none">
                  Join {preview.group_name}
                </h1>
                <p className="text-xs text-text-muted">
                  {preview.member_count} {preview.member_count === 1 ? 'member' : 'members'}
                </p>
              </div>
            </div>

            {preview.already_member ? (
              <Button
                className="w-full"
                onClick={() => router.push(`/groups/${preview.group_id}`)}
              >
                Open group
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Button>
            ) : signedIn ? (
              <Button className="w-full" loading={joining} onClick={handleJoin}>
                Join group
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Button>
            ) : (
              <div className="space-y-2.5">
                <Link
                  href={`/signup?next=${encodeURIComponent(`/join/${token}`)}`}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-md bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover transition-colors"
                >
                  Create account to join
                </Link>
                <Link
                  href={`/login?next=${encodeURIComponent(`/join/${token}`)}`}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-md bg-surface border border-border text-text text-sm font-semibold hover:bg-surface-subtle transition-colors"
                >
                  Log in to join
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
