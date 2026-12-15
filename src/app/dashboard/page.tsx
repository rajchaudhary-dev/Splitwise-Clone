'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { HandCoins, Plus, Receipt } from 'lucide-react';
import { formatCents } from '@/lib/ledger';
import { useStore, userDisplayName } from '@/lib/store';
import { AppShell } from '@/components/AppShell';
import { BalanceSummaryCard } from '@/components/ui/BalanceSummaryCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExpenseModal } from '@/components/ExpenseModal';
import { SettleUpModal } from '@/components/SettleUpModal';

export default function DashboardPage() {
  const { hydrated, currentUser, getDashboardSummary } = useStore();
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);

  const summary = getDashboardSummary();
  const youOweList = summary.friendBalances.filter((fb) =>
    Object.values(fb.netByCurrency).some((v) => v < 0)
  );
  const owedToYouList = summary.friendBalances.filter((fb) =>
    Object.values(fb.netByCurrency).some((v) => v > 0)
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-text">Dashboard</h1>
            <p className="text-sm text-text-muted">
              Overview of what you owe and what friends owe you.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={() => setExpenseOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add an expense
            </Button>
            <Button variant="secondary" onClick={() => setSettleOpen(true)}>
              <HandCoins className="w-4 h-4" aria-hidden="true" />
              Settle up
            </Button>
          </div>
        </div>

        <BalanceSummaryCard
          loading={!hydrated}
          netByCurrency={summary.netByCurrency}
          totalYouOweByCurrency={summary.totalYouOweByCurrency}
          totalOwedByCurrency={summary.totalOwedByCurrency}
          defaultCurrency={currentUser?.defaultCurrency ?? 'USD'}
        />

        {hydrated && youOweList.length === 0 && owedToYouList.length === 0 ? (
          <div className="border border-border rounded-md bg-bg">
            <EmptyState
              icon={<Receipt className="w-6 h-6" aria-hidden="true" />}
              title="You are all settled up"
              description="Add a shared bill with a friend or group to track balances here."
              action={
                <Button onClick={() => setExpenseOpen(true)}>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add an expense
                </Button>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* You owe */}
            <section className="border border-border rounded-md bg-bg overflow-hidden">
              <div className="px-4 py-3 bg-surface border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold text-text">You owe</h2>
                <span className="text-xs text-text-muted">{youOweList.length} people</span>
              </div>
              {youOweList.length === 0 ? (
                <p className="p-4 text-sm text-text-muted">You do not owe anyone right now.</p>
              ) : (
                <div className="divide-y divide-border">
                  {youOweList.map(({ friend, netByCurrency }) => (
                    <Link
                      key={friend.id}
                      href={`/friends/${friend.id}`}
                      className="flex items-center justify-between px-4 py-3 hover:bg-surface transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-pill bg-danger-surface text-danger text-xs font-bold flex items-center justify-center shrink-0">
                          {friend.firstName.charAt(0).toUpperCase()}
                        </span>
                        <span className="text-sm font-medium text-text truncate">
                          {userDisplayName(friend)}
                        </span>
                      </div>
                      <div className="text-right font-mono text-sm font-semibold text-danger tabular-nums">
                        {Object.entries(netByCurrency)
                          .filter(([, v]) => v < 0)
                          .map(([cur, v]) => (
                            <div key={cur}>you owe {formatCents(Math.abs(v), cur)}</div>
                          ))}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* You are owed */}
            <section className="border border-border rounded-md bg-bg overflow-hidden">
              <div className="px-4 py-3 bg-surface border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold text-text">You are owed</h2>
                <span className="text-xs text-text-muted">{owedToYouList.length} people</span>
              </div>
              {owedToYouList.length === 0 ? (
                <p className="p-4 text-sm text-text-muted">No one owes you right now.</p>
              ) : (
                <div className="divide-y divide-border">
                  {owedToYouList.map(({ friend, netByCurrency }) => (
                    <Link
                      key={friend.id}
                      href={`/friends/${friend.id}`}
                      className="flex items-center justify-between px-4 py-3 hover:bg-surface transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-pill bg-success-surface text-success text-xs font-bold flex items-center justify-center shrink-0">
                          {friend.firstName.charAt(0).toUpperCase()}
                        </span>
                        <span className="text-sm font-medium text-text truncate">
                          {userDisplayName(friend)}
                        </span>
                      </div>
                      <div className="text-right font-mono text-sm font-semibold text-success tabular-nums">
                        {Object.entries(netByCurrency)
                          .filter(([, v]) => v > 0)
                          .map(([cur, v]) => (
                            <div key={cur}>owes you {formatCents(v, cur)}</div>
                          ))}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      <ExpenseModal open={expenseOpen} onClose={() => setExpenseOpen(false)} />
      <SettleUpModal open={settleOpen} onClose={() => setSettleOpen(false)} />
    </AppShell>
  );
}
