'use client';

import React, { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HandCoins, Plus, Receipt, User } from 'lucide-react';
import { formatCents } from '@/lib/ledger';
import { useStore, userDisplayName } from '@/lib/store';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExpenseModal } from '@/components/ExpenseModal';
import { ExpenseRow } from '@/components/ExpenseRow';
import { SettleUpModal } from '@/components/SettleUpModal';

export default function FriendDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { state, hydrated, currentUser, getUserById, getFriendBalances } = useStore();

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);

  const friend = getUserById(id);

  if (hydrated && !friend) {
    return (
      <AppShell>
        <EmptyState
          icon={<User className="w-6 h-6" aria-hidden="true" />}
          title="Friend not found"
          description="This person is not in your friends list."
          action={<Button onClick={() => router.push('/dashboard')}>Back to dashboard</Button>}
        />
      </AppShell>
    );
  }

  const { netByCurrency, groupBreakdown } = getFriendBalances(id);
  const sharedExpenses = state.expenses
    .filter(
      (e) =>
        !e.deletedAt &&
        currentUser &&
        e.shares.some((s) => s.userId === currentUser.id) &&
        e.shares.some((s) => s.userId === id)
    )
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

  const firstCurrency = Object.keys(netByCurrency)[0] ?? currentUser?.defaultCurrency ?? 'USD';
  const primaryNet = netByCurrency[firstCurrency] ?? 0;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-pill bg-surface-subtle text-text font-bold text-base flex items-center justify-center">
              {friend?.firstName.charAt(0).toUpperCase() ?? '?'}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-text">{userDisplayName(friend)}</h1>
                {friend?.status === 'invited' && (
                  <span className="px-2 py-0.5 rounded-pill bg-warning-surface text-warning text-xs font-medium">
                    Invite pending
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted">{friend?.email}</p>
            </div>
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

        {/* Net Balance & Group Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 border border-border rounded-md bg-bg overflow-hidden">
            <div className="px-4 py-3 bg-surface border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text">Shared expenses</h2>
              <span className="text-xs text-text-muted">{sharedExpenses.length} entries</span>
            </div>

            {sharedExpenses.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-6 h-6" aria-hidden="true" />}
                title="No shared expenses yet"
                description={`Add a bill with ${friend?.firstName ?? 'this friend'} to start tracking.`}
                action={<Button onClick={() => setExpenseOpen(true)}>Add an expense</Button>}
              />
            ) : (
              <div>
                {sharedExpenses.map((exp) => (
                  <ExpenseRow key={exp.id} expense={exp} />
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <section className="border border-border rounded-md bg-bg p-4 space-y-2">
              <h2 className="text-sm font-semibold text-text">Net balance</h2>
              {Object.keys(netByCurrency).length === 0 ? (
                <p className="text-sm text-text-muted">You are settled up.</p>
              ) : (
                Object.entries(netByCurrency).map(([cur, val]) => (
                  <p
                    key={cur}
                    className={`font-mono text-base font-bold ${
                      val > 0 ? 'text-success' : val < 0 ? 'text-danger' : 'text-text-muted'
                    }`}
                  >
                    {val > 0
                      ? `${friend?.firstName} owes you ${formatCents(val, cur)}`
                      : val < 0
                      ? `You owe ${friend?.firstName} ${formatCents(Math.abs(val), cur)}`
                      : `Settled (${cur})`}
                  </p>
                ))
              )}
            </section>

            {groupBreakdown.length > 0 && (
              <section className="border border-border rounded-md bg-bg p-4 space-y-2">
                <h2 className="text-sm font-semibold text-text">Balance breakdown</h2>
                <div className="space-y-2 text-xs">
                  {groupBreakdown.map((b) => (
                    <div key={b.groupId ?? 'direct'} className="flex items-center justify-between">
                      <span className="text-text">{b.groupName}</span>
                      <span className="font-mono font-semibold">
                        {Object.entries(b.netByCurrency).map(([cur, val]) => (
                          <span key={cur} className={val > 0 ? 'text-success' : 'text-danger'}>
                            {val > 0 ? '+' : ''}
                            {formatCents(val, cur)}
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      </div>

      <ExpenseModal
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        defaultFriendId={id}
      />
      <SettleUpModal
        open={settleOpen}
        onClose={() => setSettleOpen(false)}
        defaultPayerId={primaryNet < 0 ? currentUser?.id : id}
        defaultRecipientId={primaryNet < 0 ? id : currentUser?.id}
        defaultAmountCents={Math.abs(primaryNet)}
        defaultCurrencyCode={firstCurrency}
      />
    </AppShell>
  );
}
