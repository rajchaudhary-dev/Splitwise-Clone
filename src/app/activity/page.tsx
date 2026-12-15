'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Activity } from 'lucide-react';
import { useStore } from '@/lib/store';
import { AppShell } from '@/components/AppShell';
import { EmptyState } from '@/components/ui/EmptyState';

export default function RecentActivityPage() {
  const { state, hydrated } = useStore();
  const [filter, setFilter] = useState<'all' | 'expenses' | 'payments'>('all');

  const items = state.activityLogs.filter((a) => {
    if (filter === 'expenses') return a.action.startsWith('expense_');
    if (filter === 'payments') return a.action === 'payment_recorded';
    return true;
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-text">Recent activity</h1>
            <p className="text-sm text-text-muted">Audit trail across all your groups and friends.</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-sm bg-surface border border-border">
            {(['all', 'expenses', 'payments'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 h-8 rounded-sm text-xs font-semibold capitalize transition-colors ${
                  filter === f ? 'bg-bg text-text shadow-card' : 'text-text-muted hover:text-text'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-border rounded-md bg-bg overflow-hidden">
          {!hydrated ? (
            <div className="p-6 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 bg-surface rounded-sm animate-pulse" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-6 h-6" aria-hidden="true" />}
              title="No activity yet"
              description="Expenses, settlements, and comments will appear here."
            />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm text-text">{item.summary}</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {item.groupId && (
                    <Link
                      href={`/groups/${item.groupId}`}
                      className="text-xs font-semibold text-accent hover:underline shrink-0"
                    >
                      View group
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}
