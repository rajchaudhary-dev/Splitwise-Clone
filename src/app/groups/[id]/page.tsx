'use client';

import React, { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HandCoins, Plus, Receipt, Settings, Trash2, Users } from 'lucide-react';
import { formatCents } from '@/lib/ledger';
import { useStore, userDisplayName } from '@/lib/store';
import type { GroupType } from '@/lib/types';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExpenseModal } from '@/components/ExpenseModal';
import { ExpenseRow } from '@/components/ExpenseRow';
import { SettleUpModal } from '@/components/SettleUpModal';

export default function GroupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const {
    state,
    hydrated,
    currentUser,
    getUserById,
    getGroupBalances,
    updateGroup,
    deleteGroup,
    restoreGroup,
    addGroupMember,
    removeGroupMember,
    pushToast,
  } = useStore();

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settlePreset, setSettlePreset] = useState<{
    payerId?: string;
    recipientId?: string;
    amountCents?: number;
    currencyCode?: string;
  }>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [memberError, setMemberError] = useState('');

  const group = state.groups.find((g) => g.id === id && !g.deletedAt);

  if (hydrated && !group) {
    return (
      <AppShell>
        <EmptyState
          icon={<Users className="w-6 h-6" aria-hidden="true" />}
          title="Group not found"
          description="This group may have been deleted or does not exist."
          action={<Button onClick={() => router.push('/dashboard')}>Back to dashboard</Button>}
        />
      </AppShell>
    );
  }

  const groupExpenses = state.expenses
    .filter((e) => e.groupId === id && !e.deletedAt)
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

  const { memberNetByCurrency, transfersByCurrency } = getGroupBalances(id);
  const allTransfers = Object.values(transfersByCurrency).flat();

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addGroupMember(id, newMemberEmail);
    if (!res.ok) {
      setMemberError(res.error);
      return;
    }
    setMemberError('');
    setNewMemberEmail('');
    pushToast({ variant: 'success', message: 'Member added to group.' });
  };

  const handleDeleteGroup = () => {
    deleteGroup(id);
    setSettingsOpen(false);
    pushToast({
      variant: 'info',
      message: `Deleted group "${group?.name}".`,
      undoLabel: 'Undo',
      onUndo: () => restoreGroup(id),
    });
    router.push('/dashboard');
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text">{group?.name ?? 'Loading...'}</h1>
              <span className="px-2 py-0.5 rounded-pill bg-surface-subtle text-xs font-medium text-text-muted capitalize">
                {group?.groupType}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {group?.memberIds.length ?? 0} members ·{' '}
              {group?.simplifyDebts ? 'Simplified debts enabled' : 'Pairwise debts'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={() => setExpenseOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add an expense
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setSettlePreset({});
                setSettleOpen(true);
              }}
            >
              <HandCoins className="w-4 h-4" aria-hidden="true" />
              Settle up
            </Button>
            <Button
              variant="ghost"
              aria-label="Group settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Expense Feed */}
          <div className="lg:col-span-2 border border-border rounded-md bg-bg overflow-hidden">
            <div className="px-4 py-3 bg-surface border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text">Expenses</h2>
              <span className="text-xs text-text-muted">{groupExpenses.length} entries</span>
            </div>

            {groupExpenses.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-6 h-6" aria-hidden="true" />}
                title="No group expenses yet"
                description="Add the first shared expense in this group."
                action={<Button onClick={() => setExpenseOpen(true)}>Add an expense</Button>}
              />
            ) : (
              <div>
                {groupExpenses.map((exp) => (
                  <ExpenseRow key={exp.id} expense={exp} />
                ))}
              </div>
            )}
          </div>

          {/* Right Sidebar: Suggested Transfers & Member Balances */}
          <aside className="space-y-4">
            <section className="border border-border rounded-md bg-bg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-text">Who owes whom</h2>
                <button
                  type="button"
                  onClick={() => updateGroup(id, { simplifyDebts: !group?.simplifyDebts })}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  {group?.simplifyDebts ? 'Turn off simplify' : 'Simplify debts'}
                </button>
              </div>

              {allTransfers.length === 0 ? (
                <p className="text-xs text-text-muted">Everyone in this group is settled up.</p>
              ) : (
                <div className="space-y-2">
                  {allTransfers.map((t, idx) => {
                    const from = getUserById(t.fromUserId);
                    const to = getUserById(t.toUserId);
                    return (
                      <div
                        key={idx}
                        className="p-2.5 rounded-sm bg-surface border border-border flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-text">{from?.firstName}</span>{' '}
                          <span className="text-text-muted">owes</span>{' '}
                          <span className="font-semibold text-text">{to?.firstName}</span>
                          <div className="font-mono font-bold text-danger mt-0.5">
                            {formatCents(t.amountCents, t.currencyCode)}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setSettlePreset({
                              payerId: t.fromUserId,
                              recipientId: t.toUserId,
                              amountCents: t.amountCents,
                              currencyCode: t.currencyCode,
                            });
                            setSettleOpen(true);
                          }}
                        >
                          Settle
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="border border-border rounded-md bg-bg p-4 space-y-3">
              <h2 className="text-sm font-semibold text-text">Group members</h2>
              <div className="space-y-2">
                {group?.memberIds.map((uid) => {
                  const u = getUserById(uid);
                  const nets = Object.entries(memberNetByCurrency)
                    .map(([cur, map]) => ({ cur, val: map[uid] ?? 0 }))
                    .filter((x) => x.val !== 0);
                  return (
                    <div key={uid} className="flex items-center justify-between text-xs">
                      <span className="text-text font-medium truncate">
                        {u?.id === currentUser?.id ? `${userDisplayName(u)} (You)` : userDisplayName(u)}
                      </span>
                      <div className="font-mono text-right">
                        {nets.length === 0 ? (
                          <span className="text-text-muted">settled</span>
                        ) : (
                          nets.map((n) => (
                            <span
                              key={n.cur}
                              className={n.val > 0 ? 'text-success font-semibold' : 'text-danger font-semibold'}
                            >
                              {n.val > 0 ? '+' : ''}
                              {formatCents(n.val, n.cur)}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {/* Group Settings Modal (S06) */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Group settings"
        size="md"
      >
        {group && (
          <div className="space-y-5">
            <Input
              label="Group name"
              value={group.name}
              onChange={(e) => updateGroup(id, { name: e.target.value })}
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-group-type" className="text-sm font-medium text-text">
                Group type
              </label>
              <select
                id="edit-group-type"
                value={group.groupType}
                onChange={(e) => updateGroup(id, { groupType: e.target.value as GroupType })}
                className="h-10 px-3 bg-bg border border-border-input rounded-sm text-sm text-text"
              >
                <option value="home">Home</option>
                <option value="trip">Trip</option>
                <option value="couple">Couple</option>
                <option value="other">Other</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={group.simplifyDebts}
                onChange={(e) => updateGroup(id, { simplifyDebts: e.target.checked })}
                className="h-4 w-4 rounded-sm border-border-input text-accent"
              />
              <span className="text-sm font-medium text-text">Simplify group debts</span>
            </label>

            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-text">Members</h3>
              <div className="space-y-1.5">
                {group.memberIds.map((uid) => {
                  const u = getUserById(uid);
                  return (
                    <div key={uid} className="flex items-center justify-between text-sm py-1">
                      <span>{userDisplayName(u)}</span>
                      {uid !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = removeGroupMember(id, uid);
                            if (!res.ok) {
                              pushToast({ variant: 'error', message: res.error });
                            }
                          }}
                          className="text-xs text-danger hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleAddMember} className="flex gap-2 pt-2">
                <input
                  type="email"
                  placeholder="Add member by email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  className="flex-1 h-9 px-3 bg-bg border border-border-input rounded-sm text-sm"
                  required
                />
                <Button size="sm" type="submit">
                  Add
                </Button>
              </form>
              {memberError && <p className="text-xs text-danger">{memberError}</p>}
            </div>

            <div className="border-t border-border pt-4 flex items-center justify-between">
              <Button variant="danger" size="sm" onClick={handleDeleteGroup}>
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Delete group
              </Button>
              <Button variant="secondary" onClick={() => setSettingsOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ExpenseModal
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        defaultGroupId={id}
      />
      <SettleUpModal
        open={settleOpen}
        onClose={() => setSettleOpen(false)}
        defaultGroupId={id}
        defaultPayerId={settlePreset.payerId}
        defaultRecipientId={settlePreset.recipientId}
        defaultAmountCents={settlePreset.amountCents}
        defaultCurrencyCode={settlePreset.currencyCode}
      />
    </AppShell>
  );
}
