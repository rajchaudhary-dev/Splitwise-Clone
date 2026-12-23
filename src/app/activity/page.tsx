'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatDateIN, formatPaise } from '@/lib/ledger';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

interface ActivityRow {
  id: string;
  group_id: string;
  action: string;
  summary: string;
  metadata: { amount_paise?: number } | null;
  created_at: string;
  groups: { name: string } | null;
  profiles: { full_name: string } | null;
}

type ActivityFilter = 'all' | 'expenses' | 'settlements';

export default function ActivityPage() {
  const [items, setItems] = useState<ActivityRow[]>([]);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadActivity = useCallback(async () => {
    setError('');
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }

    const { data, error: actErr } = await supabase
      .from('activity')
      .select(
        'id, group_id, action, summary, metadata, created_at, groups(name), profiles!activity_actor_id_fkey(full_name)'
      )
      .order('created_at', { ascending: false })
      .limit(50);

    if (actErr) {
      setError(actErr.message);
    } else {
      setItems((data as unknown as ActivityRow[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const filtered = items.filter((item) => {
    if (filter === 'expenses') return item.action.startsWith('expense_');
    if (filter === 'settlements') return item.action === 'settlement_recorded';
    return true;
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-normal text-4xl sm:text-5xl tracking-tight text-text leading-none">
              Activity
            </h1>
            <p className="text-sm text-text-muted">Recent updates across your groups.</p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-sm bg-surface border border-border">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'expenses', label: 'Expenses' },
                { id: 'settlements', label: 'Settlements' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 h-8 rounded-sm text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-bg text-accent shadow-card'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-md border border-danger/30 bg-danger-surface text-sm text-danger flex items-center justify-between gap-3"
          >
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={loadActivity}>
              Retry
            </Button>
          </div>
        )}

        <div className="rounded-lg border border-border bg-surface shadow-card overflow-hidden">
          {loading ? (
            <div className="p-4 space-y-3" role="status" aria-label="Loading activity">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 rounded-sm bg-surface animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-6 h-6" aria-hidden="true" />}
              title="No activity yet"
              description={
                filter === 'all'
                  ? 'Group creation, expenses, and settlements will appear here.'
                  : 'No matching entries for this filter.'
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((item) => {
                const amountPaise = item.metadata?.amount_paise;
                return (
                  <li key={item.id} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm text-text">
                        <span className="font-semibold">
                          {item.profiles?.full_name ?? 'Member'}
                        </span>{' '}
                        {item.summary}
                        {typeof amountPaise === 'number' && amountPaise > 0 && (
                          <span className="font-mono font-semibold tabular-nums ml-1.5">
                            ({formatPaise(amountPaise)})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-text-muted mt-0.5">
                        {item.groups?.name ? `${item.groups.name} · ` : ''}
                        {formatDateIN(item.created_at, { includeTime: true })}
                      </p>
                    </div>
                    <Link
                      href={`/groups/${item.group_id}`}
                      className="text-xs font-semibold text-accent hover:underline shrink-0"
                    >
                      View group
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}
