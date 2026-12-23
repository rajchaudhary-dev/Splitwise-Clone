'use client';

import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  Check,
  Copy,
  Crown,
  HandCoins,
  Link2,
  LogOut,
  MoreVertical,
  Receipt,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatDateIN, formatPaise, simplifyDebts, type SplitType } from '@/lib/ledger';
import { AppShell } from '@/components/AppShell';
import { ExpenseModal, type EditableExpense } from '@/components/ExpenseModal';
import { SettleUpModal, type SettlePreset } from '@/components/SettleUpModal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';

interface MemberProfile {
  userId: string;
  role: 'owner' | 'member';
  fullName: string;
  email: string;
  upiId: string | null;
  netPaise: number;
}

interface InviteRow {
  id: string;
  token: string;
  expires_at: string;
  revoked_at: string | null;
}

interface ExpenseItem {
  id: string;
  description: string;
  amount_paise: number;
  paid_by: string;
  split_type: SplitType;
  expense_date: string;
  created_at: string;
  expense_splits: { user_id: string; amount_paise: number }[];
}

interface SettlementItem {
  id: string;
  from_user_id: string;
  to_user_id: string;
  amount_paise: number;
  note: string;
  settled_at: string;
  created_by: string;
}

type LedgerEntry =
  | { kind: 'expense'; dateStr: string; sortTs: number; item: ExpenseItem }
  | { kind: 'settlement'; dateStr: string; sortTs: number; item: SettlementItem };

function splitTypeText(splitType: SplitType): string {
  if (splitType === 'equal') return 'split equally';
  if (splitType === 'exact') return 'split exact';
  return 'split by percent';
}

export default function GroupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [archivedAt, setArchivedAt] = useState<string | null>(null);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  // Members modal
  const [manageOpen, setManageOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [manageError, setManageError] = useState('');
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [transferringUserId, setTransferringUserId] = useState<string | null>(null);
  const [leavingGroup, setLeavingGroup] = useState(false);
  const [archivingGroup, setArchivingGroup] = useState(false);
  const [openMemberMenuId, setOpenMemberMenuId] = useState<string | null>(null);

  // Settlement detail & delete modal
  const [selectedSettlement, setSelectedSettlement] = useState<SettlementItem | null>(null);
  const [confirmDeleteSettlement, setConfirmDeleteSettlement] = useState(false);
  const [deletingSettlement, setDeletingSettlement] = useState(false);

  // Expense & Settle Up modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<EditableExpense | null>(null);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [settlePreset, setSettlePreset] = useState<SettlePreset | null>(null);

  const loadGroup = useCallback(async () => {
    setError('');
    setNotFound(false);
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.replace(`/login?next=/groups/${id}`);
      return;
    }
    setCurrentUserId(user.id);

    const groupRes = await supabase
      .from('groups')
      .select('id, name, archived_at')
      .eq('id', id)
      .maybeSingle();

    if (groupRes.error) {
      setError(groupRes.error.message);
      setLoading(false);
      return;
    }
    if (!groupRes.data) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setGroupName(groupRes.data.name);
    setRenameValue(groupRes.data.name);
    setArchivedAt(groupRes.data.archived_at ?? null);

    const [membersRes, balancesRes, invitesRes, expensesRes, settlementsRes] = await Promise.all([
      supabase
        .from('group_members')
        .select('user_id, role, profiles(full_name, email, upi_id)')
        .eq('group_id', id),
      supabase
        .from('group_member_balances')
        .select('user_id, net_paise')
        .eq('group_id', id),
      supabase
        .from('invites')
        .select('id, token, expires_at, revoked_at')
        .eq('group_id', id)
        .is('revoked_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }),
      supabase
        .from('expenses')
        .select(
          'id, description, amount_paise, paid_by, split_type, expense_date, created_at, expense_splits(user_id, amount_paise)'
        )
        .eq('group_id', id)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('settlements')
        .select('id, from_user_id, to_user_id, amount_paise, note, settled_at, created_by')
        .eq('group_id', id)
        .order('settled_at', { ascending: false }),
    ]);

    if (
      membersRes.error ||
      balancesRes.error ||
      invitesRes.error ||
      expensesRes.error ||
      settlementsRes.error
    ) {
      setError(
        membersRes.error?.message ??
          balancesRes.error?.message ??
          invitesRes.error?.message ??
          expensesRes.error?.message ??
          settlementsRes.error?.message ??
          'Failed to load group.'
      );
      setLoading(false);
      return;
    }

    const balMap = new Map<string, number>();
    for (const b of balancesRes.data ?? []) {
      balMap.set(b.user_id, Number(b.net_paise ?? 0));
    }

    const memberList: MemberProfile[] = (membersRes.data ?? []).map((m) => {
      const prof = m.profiles as unknown as {
        full_name?: string;
        email?: string;
        upi_id?: string | null;
      } | null;
      return {
        userId: m.user_id,
        role: m.role as 'owner' | 'member',
        fullName: prof?.full_name ?? 'Member',
        email: prof?.email ?? '',
        upiId: prof?.upi_id ?? null,
        netPaise: balMap.get(m.user_id) ?? 0,
      };
    });

    setMembers(memberList);
    setInvites(invitesRes.data ?? []);
    setExpenses((expensesRes.data as unknown as ExpenseItem[]) ?? []);
    setSettlements((settlementsRes.data as unknown as SettlementItem[]) ?? []);
    setLoading(false);
  }, [id, router]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  const groupedLedger = useMemo(() => {
    const expEntries: LedgerEntry[] = expenses.map((item) => ({
      kind: 'expense',
      dateStr: item.expense_date,
      sortTs: new Date(`${item.expense_date}T12:00:00Z`).getTime(),
      item,
    }));
    const setEntries: LedgerEntry[] = settlements.map((item) => ({
      kind: 'settlement',
      dateStr: item.settled_at.slice(0, 10),
      sortTs: new Date(item.settled_at).getTime(),
      item,
    }));
    const sorted = [...expEntries, ...setEntries].sort((a, b) => b.sortTs - a.sortTs);

    const groupsByDate: { dateStr: string; label: string; entries: LedgerEntry[] }[] = [];
    const map = new Map<string, LedgerEntry[]>();

    for (const entry of sorted) {
      const list = map.get(entry.dateStr);
      if (list) {
        list.push(entry);
      } else {
        const next = [entry];
        map.set(entry.dateStr, next);
        const label = formatDateIN(entry.dateStr, { includeYear: false });
        groupsByDate.push({ dateStr: entry.dateStr, label, entries: next });
      }
    }
    return groupsByDate;
  }, [expenses, settlements]);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (renaming) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setManageError('Group name cannot be empty.');
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    setRenaming(true);
    try {
      const { error: upErr } = await supabase.rpc('rename_group', {
        p_group_id: id,
        p_name: trimmed,
      });
      if (upErr) {
        setManageError(upErr.message);
        return;
      }
      setGroupName(trimmed);
    } finally {
      setRenaming(false);
    }
  };

  const handleCreateInvite = async () => {
    if (creatingInvite || !currentUserId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    setCreatingInvite(true);
    try {
      const { data, error: invErr } = await supabase
        .from('invites')
        .insert({ group_id: id, created_by: currentUserId })
        .select('id, token, expires_at, revoked_at')
        .single();
      if (invErr) {
        setManageError(invErr.message);
        return;
      }
      if (data) {
        setInvites((prev) => [data, ...prev]);
      }
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    const { error: revErr } = await supabase
      .from('invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', inviteId);
    if (revErr) {
      setManageError(revErr.message);
      return;
    }
    setInvites((prev) => prev.filter((i) => i.id !== inviteId));
  };

  const handleCopyInvite = async (token: string) => {
    const url = `${window.location.origin}/join/${token}`;
    await navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken((cur) => (cur === token ? null : cur)), 2000);
  };

  const handleRemoveMember = async (targetUserId: string) => {
    if (removingUserId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    setRemovingUserId(targetUserId);
    try {
      const { error: rpcErr } = await supabase.rpc('remove_group_member', {
        p_group_id: id,
        p_user_id: targetUserId,
      });
      if (rpcErr) {
        setManageError(rpcErr.message);
        return;
      }
      await loadGroup();
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleTransferOwnership = async (newOwnerId: string) => {
    if (transferringUserId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    setTransferringUserId(newOwnerId);
    try {
      const { error: rpcErr } = await supabase.rpc('transfer_group_ownership', {
        p_group_id: id,
        p_new_owner_id: newOwnerId,
      });
      if (rpcErr) {
        setManageError(rpcErr.message);
        return;
      }
      await loadGroup();
    } finally {
      setTransferringUserId(null);
    }
  };

  const handleLeaveGroup = async () => {
    if (leavingGroup) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    setLeavingGroup(true);
    try {
      const { error: rpcErr } = await supabase.rpc('leave_group', { p_group_id: id });
      if (rpcErr) {
        setManageError(rpcErr.message);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } finally {
      setLeavingGroup(false);
    }
  };

  const handleArchiveGroup = async () => {
    if (archivingGroup) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setManageError('');
    setArchivingGroup(true);
    try {
      const { error: rpcErr } = await supabase.rpc('archive_group', { p_group_id: id });
      if (rpcErr) {
        setManageError(rpcErr.message);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } finally {
      setArchivingGroup(false);
    }
  };

  const handleDeleteSettlement = async () => {
    if (!selectedSettlement || deletingSettlement) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setError('');
    setDeletingSettlement(true);
    try {
      const { error: rpcErr } = await supabase.rpc('delete_settlement', {
        p_settlement_id: selectedSettlement.id,
      });
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      setSelectedSettlement(null);
      setConfirmDeleteSettlement(false);
      await loadGroup();
    } finally {
      setDeletingSettlement(false);
    }
  };

  const memberName = (uid: string) =>
    members.find((m) => m.userId === uid)?.fullName ?? 'Member';

  const isOwner = members.some((m) => m.userId === currentUserId && m.role === 'owner');
  const isArchived = Boolean(archivedAt);
  const myBalancePaise = members.find((m) => m.userId === currentUserId)?.netPaise ?? 0;
  const totalSpentPaise = expenses.reduce((sum, e) => sum + e.amount_paise, 0);

  const transfers = simplifyDebts(
    members.map((m) => ({ userId: m.userId, netPaise: m.netPaise }))
  );

  const myTransfers = transfers.filter(
    (t) => t.fromUserId === currentUserId || t.toUserId === currentUserId
  );

  let balanceWords = 'All settled up';
  let balanceAmount = '';
  let balanceAmountClass = 'text-text';
  let defaultSettlePreset: SettlePreset | null = null;

  if (myTransfers.length === 1) {
    const only = myTransfers[0];
    defaultSettlePreset = {
      fromUserId: only.fromUserId,
      toUserId: only.toUserId,
      amountPaise: only.amountPaise,
    };
    if (only.toUserId === currentUserId) {
      balanceWords = `${memberName(only.fromUserId)} owes you `;
      balanceAmount = formatPaise(only.amountPaise);
      balanceAmountClass = 'text-success';
    } else {
      balanceWords = `You owe ${memberName(only.toUserId)} `;
      balanceAmount = formatPaise(only.amountPaise);
      balanceAmountClass = 'text-danger';
    }
  } else if (myBalancePaise > 0) {
    balanceWords = 'You are owed ';
    balanceAmount = formatPaise(myBalancePaise);
    balanceAmountClass = 'text-success';
  } else if (myBalancePaise < 0) {
    balanceWords = 'You owe ';
    balanceAmount = formatPaise(Math.abs(myBalancePaise));
    balanceAmountClass = 'text-danger';
  }

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-[680px] mx-auto space-y-6">
          <div className="h-12 w-48 rounded-[6px] bg-surface-subtle animate-pulse" />
          <div className="h-10 w-72 rounded-[6px] bg-surface-subtle animate-pulse" />
          <div className="h-64 border-t border-border animate-pulse" />
        </div>
      </AppShell>
    );
  }

  if (notFound) {
    return (
      <AppShell>
        <div className="max-w-[680px] mx-auto">
          <EmptyState
            icon={<Users className="w-6 h-6" aria-hidden="true" />}
            title="Group not found"
            description="You may not have access to this group, or it does not exist."
            action={
              <Button onClick={() => router.push('/dashboard')}>
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                Back to dashboard
              </Button>
            }
          />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-[680px] mx-auto space-y-6">
        {/* Header */}
        <header className="space-y-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-[14px] text-text-muted hover:text-text"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            Dashboard
          </Link>

          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[20px] font-semibold leading-[1.3] text-text">{groupName}</h1>
                {isArchived && (
                  <span className="text-[14px] text-text-muted">· Archived</span>
                )}
              </div>
              <p className="text-[14px] text-text-muted tabular-nums">
                {members.length} {members.length === 1 ? 'member' : 'members'} · Total spent{' '}
                {formatPaise(totalSpentPaise)}
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setManageError('');
                setOpenMemberMenuId(null);
                setManageOpen(true);
              }}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              Members ({members.length})
            </Button>
          </div>
        </header>

        {/* Balance + Actions */}
        <section className="space-y-4 pb-6 border-b border-border">
          <p className="text-[32px] font-semibold leading-[1.15] text-text tabular-nums">
            <span>{balanceWords}</span>
            {balanceAmount && <span className={balanceAmountClass}>{balanceAmount}</span>}
          </p>

          {!isArchived && (
            <div className="flex items-center gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
              >
                Add expense
              </Button>
              <Button
                variant="secondary"
                disabled={members.length < 2}
                onClick={() => {
                  setSettlePreset(defaultSettlePreset);
                  setSettleModalOpen(true);
                }}
              >
                Settle up
              </Button>
            </div>
          )}
        </section>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-[6px] border border-danger/30 bg-danger-surface text-[14px] text-danger"
          >
            {error}
          </div>
        )}

        {/* Who pays whom (only for groups with 3 or more members) */}
        {members.length >= 3 && transfers.length > 0 && (
          <section className="space-y-2 pb-6 border-b border-border">
            <h2 className="text-[14px] font-semibold text-text-muted">Who pays whom</h2>
            <ul className="divide-y divide-border">
              {transfers.map((t) => {
                const isOwedToMe = t.toUserId === currentUserId;
                const isIOwe = t.fromUserId === currentUserId;
                const amountTone = isOwedToMe
                  ? 'text-success'
                  : isIOwe
                  ? 'text-danger'
                  : 'text-text-muted';

                return (
                  <li key={`${t.fromUserId}-${t.toUserId}`}>
                    <button
                      type="button"
                      disabled={isArchived}
                      onClick={() => {
                        setSettlePreset({
                          fromUserId: t.fromUserId,
                          toUserId: t.toUserId,
                          amountPaise: t.amountPaise,
                        });
                        setSettleModalOpen(true);
                      }}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-[16px] text-left hover:bg-surface-subtle/50 rounded-[6px] px-1 -mx-1 transition-colors disabled:hover:bg-transparent disabled:cursor-default"
                    >
                      <span className="truncate text-text">
                        {isOwedToMe
                          ? `${memberName(t.fromUserId)} owes you`
                          : isIOwe
                          ? `You owe ${memberName(t.toUserId)}`
                          : `${memberName(t.fromUserId)} owes ${memberName(t.toUserId)}`}
                      </span>
                      <span className={`font-semibold tabular-nums shrink-0 ${amountTone}`}>
                        {formatPaise(t.amountPaise)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Dated Ledger */}
        <section>
          {groupedLedger.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-6 h-6" aria-hidden="true" />}
              title="No entries yet"
              description="Add an expense or share an invite link so others can join."
            />
          ) : (
            <div className="space-y-6">
              {groupedLedger.map((day) => (
                <div key={day.dateStr}>
                  <h2 className="text-[14px] text-text-muted pb-2 border-b border-border">
                    {day.label}
                  </h2>

                  <ul className="divide-y divide-border border-b border-border">
                    {day.entries.map((entry) => {
                      if (entry.kind === 'expense') {
                        const exp = entry.item;
                        const mySplitPaise =
                          exp.expense_splits?.find((sp) => sp.user_id === currentUserId)
                            ?.amount_paise ?? 0;
                        const iPaid = exp.paid_by === currentUserId;

                        let shareEl: React.ReactNode = (
                          <span className="text-text-muted">Not involved</span>
                        );
                        if (iPaid) {
                          const lentPaise = exp.amount_paise - mySplitPaise;
                          shareEl =
                            lentPaise > 0 ? (
                              <span className="text-success tabular-nums">
                                You lent {formatPaise(lentPaise)}
                              </span>
                            ) : (
                              <span className="text-text-muted">Paid for yourself</span>
                            );
                        } else if (mySplitPaise > 0) {
                          shareEl = (
                            <span className="text-danger tabular-nums">
                              You borrowed {formatPaise(mySplitPaise)}
                            </span>
                          );
                        }

                        return (
                          <li key={`exp-${exp.id}`}>
                            <button
                              type="button"
                              disabled={isArchived}
                              onClick={() => {
                                setEditingExpense({
                                  id: exp.id,
                                  description: exp.description,
                                  amount_paise: exp.amount_paise,
                                  paid_by: exp.paid_by,
                                  split_type: exp.split_type,
                                  expense_date: exp.expense_date,
                                  splits: exp.expense_splits ?? [],
                                });
                                setExpenseModalOpen(true);
                              }}
                              className="w-full text-left py-3.5 flex items-start justify-between gap-4 hover:bg-surface-subtle/40 transition-colors disabled:hover:bg-transparent disabled:cursor-default"
                            >
                              <div className="min-w-0">
                                <p className="text-[16px] text-text truncate">{exp.description}</p>
                                <p className="text-[14px] text-text-muted mt-0.5">
                                  {iPaid ? 'You' : memberName(exp.paid_by)} paid,{' '}
                                  {splitTypeText(exp.split_type)}
                                </p>
                              </div>

                              <div className="text-right shrink-0">
                                <p className="text-[16px] font-semibold text-text tabular-nums">
                                  {formatPaise(exp.amount_paise)}
                                </p>
                                <p className="text-[14px] mt-0.5">{shareEl}</p>
                              </div>
                            </button>
                          </li>
                        );
                      }

                      const s = entry.item;
                      const paidToMe = s.to_user_id === currentUserId;
                      const paidByMe = s.from_user_id === currentUserId;
                      const label = paidToMe
                        ? `${memberName(s.from_user_id)} paid you`
                        : paidByMe
                        ? `You paid ${memberName(s.to_user_id)}`
                        : `${memberName(s.from_user_id)} paid ${memberName(s.to_user_id)}`;

                      return (
                        <li key={`set-${s.id}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteSettlement(false);
                              setSelectedSettlement(s);
                            }}
                            className="w-full text-left py-3.5 flex items-start justify-between gap-4 hover:bg-surface-subtle/40 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-[16px] text-text truncate">{label}</p>
                              <p className="text-[14px] text-text-muted mt-0.5 inline-flex items-center gap-1.5">
                                <HandCoins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Settlement{s.note ? ` · ${s.note}` : ''}</span>
                              </p>
                            </div>
                            <span className="text-[16px] font-semibold text-text-muted tabular-nums shrink-0">
                              {formatPaise(s.amount_paise)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Settlement Detail Modal (with delete confirmation) */}
      <Modal
        open={Boolean(selectedSettlement)}
        onClose={() => {
          if (!deletingSettlement) {
            setSelectedSettlement(null);
            setConfirmDeleteSettlement(false);
          }
        }}
        title="Settlement details"
        size="sm"
      >
        {selectedSettlement && (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-[16px] font-semibold text-text">
                {selectedSettlement.to_user_id === currentUserId
                  ? `${memberName(selectedSettlement.from_user_id)} paid you`
                  : selectedSettlement.from_user_id === currentUserId
                  ? `You paid ${memberName(selectedSettlement.to_user_id)}`
                  : `${memberName(selectedSettlement.from_user_id)} paid ${memberName(
                      selectedSettlement.to_user_id
                    )}`}
              </p>
              <p className="text-[20px] font-semibold text-text tabular-nums">
                {formatPaise(selectedSettlement.amount_paise)}
              </p>
              <p className="text-[14px] text-text-muted">
                {formatDateIN(selectedSettlement.settled_at)}
                {selectedSettlement.note ? ` · ${selectedSettlement.note}` : ''}
              </p>
            </div>

            {!isArchived &&
              (selectedSettlement.created_by === currentUserId || isOwner) && (
                <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                  {!confirmDeleteSettlement ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmDeleteSettlement(true)}
                    >
                      <Trash2 className="w-4 h-4 shrink-0 text-danger" aria-hidden="true" />
                      Delete settlement
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="danger"
                        size="sm"
                        loading={deletingSettlement}
                        onClick={handleDeleteSettlement}
                      >
                        Confirm delete
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={deletingSettlement}
                        onClick={() => setConfirmDeleteSettlement(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              )}
          </div>
        )}
      </Modal>

      {/* Members & Invites Modal */}
      <Modal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title="Members & invite links"
        size="md"
      >
        <div className="space-y-6">
          {manageError && (
            <p role="alert" className="text-[14px] text-danger bg-danger-surface rounded-[6px] px-3 py-2">
              {manageError}
            </p>
          )}

          {!isArchived && (
            <form onSubmit={handleRename} className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Group name"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <Button type="submit" variant="secondary" loading={renaming}>
                Rename
              </Button>
            </form>
          )}

          {!isArchived && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-text">Invite links</h3>
                <Button size="sm" variant="secondary" onClick={handleCreateInvite} loading={creatingInvite}>
                  <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Create link
                </Button>
              </div>
              {invites.length === 0 ? (
                <p className="text-[14px] text-text-muted">
                  No active invite links. Create one to invite members (expires in 7 days).
                </p>
              ) : (
                <ul className="space-y-2">
                  {invites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-[6px] border border-border text-[14px]"
                    >
                      <div className="min-w-0">
                        <p className="text-text truncate">
                          {typeof window !== 'undefined' ? window.location.origin : ''}/join/{inv.token}
                        </p>
                        <p className="text-text-muted">
                          Expires {formatDateIN(inv.expires_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleCopyInvite(inv.token)}
                        >
                          {copiedToken === inv.token ? (
                            <>
                              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          aria-label="Revoke invite link"
                          className="p-2 rounded-[6px] text-text-muted hover:text-danger hover:bg-danger-surface"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-[14px] font-semibold text-text">Members</h3>
            <ul className="divide-y divide-border border border-border rounded-[6px]">
              {members.map((m) => (
                <li
                  key={m.userId}
                  className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[14px]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-text truncate">
                      {m.fullName}
                      {m.userId === currentUserId ? ' (you)' : ''}
                      {m.role === 'owner' ? ' · Owner' : ''}
                    </p>
                    <p className="text-text-muted truncate">{m.email}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 relative">
                    <span className="tabular-nums text-text-muted text-right">
                      {formatPaise(m.netPaise)}
                    </span>
                    {!isArchived && isOwner && m.role !== 'owner' && m.userId !== currentUserId ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Actions for ${m.fullName}`}
                          aria-expanded={openMemberMenuId === m.userId}
                          onClick={() =>
                            setOpenMemberMenuId((cur) => (cur === m.userId ? null : m.userId))
                          }
                          className="p-1.5 rounded-[6px] text-text-muted hover:text-text hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <MoreVertical className="w-4 h-4" aria-hidden="true" />
                        </button>
                        {openMemberMenuId === m.userId && (
                          <div className="absolute right-0 top-full mt-1 z-20 w-44 rounded-[6px] border border-border bg-bg py-1">
                            <button
                              type="button"
                              disabled={transferringUserId === m.userId}
                              onClick={() => {
                                setOpenMemberMenuId(null);
                                handleTransferOwnership(m.userId);
                              }}
                              className="w-full px-3 py-2 text-left text-[14px] text-text hover:bg-surface-subtle flex items-center gap-2 disabled:opacity-50"
                            >
                              <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              Make owner
                            </button>
                            <button
                              type="button"
                              disabled={removingUserId === m.userId}
                              onClick={() => {
                                setOpenMemberMenuId(null);
                                handleRemoveMember(m.userId);
                              }}
                              className="w-full px-3 py-2 text-left text-[14px] text-danger hover:bg-danger-surface flex items-center gap-2 disabled:opacity-50"
                            >
                              <UserMinus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              Remove
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      isOwner && <span className="w-7" aria-hidden="true" />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {!isArchived && (
            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
              {isOwner ? (
                <Button
                  size="sm"
                  variant="danger"
                  loading={archivingGroup}
                  onClick={handleArchiveGroup}
                >
                  <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Archive group
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="danger"
                  loading={leavingGroup}
                  onClick={handleLeaveGroup}
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Leave group
                </Button>
              )}
              <span className="text-[14px] text-text-muted">
                {isOwner
                  ? 'All balances must be ₹0.00 to archive.'
                  : 'Your balance must be ₹0.00 to leave.'}
              </span>
            </div>
          )}
        </div>
      </Modal>

      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        groupId={id}
        members={members.map((m) => ({ userId: m.userId, fullName: m.fullName }))}
        currentUserId={currentUserId}
        expense={editingExpense}
        onSaved={loadGroup}
      />

      <SettleUpModal
        open={settleModalOpen}
        onClose={() => setSettleModalOpen(false)}
        groupId={id}
        groupName={groupName}
        members={members.map((m) => ({
          userId: m.userId,
          fullName: m.fullName,
          upiId: m.upiId,
        }))}
        currentUserId={currentUserId}
        preset={settlePreset}
        onSettled={loadGroup}
      />
    </AppShell>
  );
}
