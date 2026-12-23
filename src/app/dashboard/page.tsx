'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatPaise } from '@/lib/ledger';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { CreateGroupModal } from '@/components/CreateGroupModal';

interface GroupBalanceRow {
  id: string;
  name: string;
  archivedAt: string | null;
  netPaise: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<GroupBalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setError('');
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }

    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      router.replace('/login?next=/dashboard');
      return;
    }

    const [groupsRes, balancesRes] = await Promise.all([
      supabase.from('groups').select('id, name, archived_at').order('created_at', { ascending: false }),
      supabase
        .from('group_member_balances')
        .select('group_id, net_paise')
        .eq('user_id', user.id),
    ]);

    if (groupsRes.error) {
      setError(groupsRes.error.message);
      setLoading(false);
      return;
    }
    if (balancesRes.error) {
      setError(balancesRes.error.message);
      setLoading(false);
      return;
    }

    const balanceMap = new Map<string, number>();
    for (const row of balancesRes.data ?? []) {
      balanceMap.set(row.group_id, Number(row.net_paise ?? 0));
    }

    setGroups(
      (groupsRes.data ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        archivedAt: g.archived_at ?? null,
        netPaise: balanceMap.get(g.id) ?? 0,
      }))
    );
    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeGroups = groups.filter((g) => !g.archivedAt);
  const archivedGroups = groups.filter((g) => Boolean(g.archivedAt));
  const totalNetPaise = activeGroups.reduce((acc, g) => acc + g.netPaise, 0);
  const totalOwedToYouPaise = activeGroups.reduce((acc, g) => acc + (g.netPaise > 0 ? g.netPaise : 0), 0);
  const totalYouOwePaise = activeGroups.reduce((acc, g) => acc + (g.netPaise < 0 ? Math.abs(g.netPaise) : 0), 0);

  const netLabel =
    totalNetPaise > 0
      ? 'Overall, you are owed'
      : totalNetPaise < 0
      ? 'Overall, you owe'
      : 'All settled up';

  const netColor =
    totalNetPaise > 0 ? 'text-success' : totalNetPaise < 0 ? 'text-danger' : 'text-text-muted';

  return (
    <AppShell
      groups={activeGroups.map((g) => ({ id: g.id, name: g.name }))}
      onGroupCreated={(groupId) => router.push(`/groups/${groupId}`)}
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-normal text-4xl sm:text-5xl tracking-tight text-text leading-none">
              Dashboard
            </h1>
            <p className="text-sm text-text-muted">Your net balance across all groups.</p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            New group
          </Button>
        </div>

        {/* Single Net Balance */}
        {loading ? (
          <div
            className="h-28 rounded-lg bg-surface border border-border animate-pulse"
            role="status"
            aria-label="Loading balance"
          />
        ) : (
          <section className="rounded-lg bg-surface border border-border p-6 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-text-muted">{netLabel}</p>
                <p
                  className={`mt-1.5 text-3xl sm:text-4xl font-semibold tabular-nums ${netColor}`}
                >
                  {totalNetPaise === 0
                    ? formatPaise(0)
                    : `${totalNetPaise > 0 ? '+' : '-'}${formatPaise(Math.abs(totalNetPaise))}`}
                </p>
              </div>
              <span className="text-xs font-medium text-text-muted px-2.5 py-1 rounded-[6px] bg-surface-subtle">
                {activeGroups.length} {activeGroups.length === 1 ? 'group' : 'groups'}
              </span>
            </div>

            <div className="pt-3 border-t border-border flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
              <span className="text-text-muted">
                You owe:{' '}
                <strong className={`font-semibold tabular-nums ${totalYouOwePaise > 0 ? 'text-danger' : 'text-text'}`}>
                  {formatPaise(totalYouOwePaise)}
                </strong>
              </span>
              <span className="text-text-muted">
                You&apos;re owed:{' '}
                <strong className={`font-semibold tabular-nums ${totalOwedToYouPaise > 0 ? 'text-success' : 'text-text'}`}>
                  {formatPaise(totalOwedToYouPaise)}
                </strong>
              </span>
            </div>
          </section>
        )}

        {error && (
          <div
            role="alert"
            className="p-4 rounded-md border border-danger/30 bg-danger-surface text-sm text-danger flex items-center justify-between gap-3"
          >
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={loadDashboard}>
              Retry
            </Button>
          </div>
        )}

        {/* Groups List */}
        {!loading && !error && activeGroups.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface shadow-card">
            <EmptyState
              icon={<Users className="w-6 h-6" aria-hidden="true" />}
              title="No active groups"
              description="Create a group or open an invite link from a friend to start splitting expenses."
              action={
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Create a group
                </Button>
              }
            />
          </div>
        ) : (
          !loading && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-text-muted">Your groups</h2>
              <div className="rounded-lg border border-border bg-surface shadow-card divide-y divide-border overflow-hidden">
                {activeGroups.map((g) => {
                  const statusText =
                    g.netPaise > 0
                      ? `you are owed ${formatPaise(g.netPaise)}`
                      : g.netPaise < 0
                      ? `you owe ${formatPaise(Math.abs(g.netPaise))}`
                      : 'settled up';
                  const tone =
                    g.netPaise > 0
                      ? 'text-success bg-success-surface'
                      : g.netPaise < 0
                      ? 'text-danger bg-danger-surface'
                      : 'text-text-muted bg-surface-subtle';

                  return (
                    <Link
                      key={g.id}
                      href={`/groups/${g.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-surface-subtle/50 transition-colors min-h-[64px] group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-9 h-9 rounded-md bg-surface-subtle border border-border text-text font-bold text-sm flex items-center justify-center shrink-0"
                        >
                          {g.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="text-sm font-semibold text-text truncate">{g.name}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums px-2.5 py-1 rounded-pill ${tone}`}
                        >
                          {statusText}
                        </span>
                        <ChevronRight
                          className="w-4 h-4 text-text-muted group-hover:translate-x-0.5 transition-transform"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )
        )}

        {!loading && archivedGroups.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider">
              Archived groups
            </h2>
            <div className="rounded-md border border-border bg-surface/60 divide-y divide-border overflow-hidden">
              {archivedGroups.map((g) => (
                <Link
                  key={g.id}
                  href={`/groups/${g.id}`}
                  className="flex items-center justify-between px-4 py-3 text-sm text-text-muted hover:text-text hover:bg-surface-subtle/40 transition-colors"
                >
                  <span className="truncate">{g.name}</span>
                  <span className="text-xs">Archived</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(groupId) => {
          setCreateOpen(false);
          router.push(`/groups/${groupId}`);
        }}
      />
    </AppShell>
  );
}
