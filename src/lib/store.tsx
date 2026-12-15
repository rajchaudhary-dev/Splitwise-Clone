'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  computeSplitShares,
  formatCents,
  simplifyDebts,
  type SplitMethod,
  type SplitParticipantInput,
  type Transfer,
} from './ledger';
import { SEED_STATE } from './seed';
import type {
  ActivityAction,
  AppState,
  Expense,
  Group,
  GroupType,
  RepeatInterval,
  User,
} from './types';

const STORAGE_KEY = 'squareup_state_v1';

export interface ToastItem {
  id: string;
  variant: 'success' | 'error' | 'info';
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function userDisplayName(user: User | undefined): string {
  if (!user) return 'Unknown User';
  return `${user.firstName} ${user.lastName}`.trim() || user.email;
}

interface StoreContextValue {
  state: AppState;
  hydrated: boolean;
  currentUser: User | null;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Auth
  signUp: (input: { firstName: string; lastName: string; email: string; defaultCurrency: string }) => {
    ok: true;
    claimedCount: number;
  } | { ok: false; error: string };
  logIn: (email: string) => { ok: true } | { ok: false; error: string };
  logOut: () => void;

  // Groups
  createGroup: (input: {
    name: string;
    groupType: GroupType;
    simplifyDebts: boolean;
    memberEmails: string[];
  }) => { ok: true; group: Group } | { ok: false; error: string };
  updateGroup: (
    groupId: string,
    patch: { name?: string; groupType?: GroupType; simplifyDebts?: boolean }
  ) => void;
  deleteGroup: (groupId: string) => void;
  restoreGroup: (groupId: string) => void;
  addGroupMember: (groupId: string, email: string) => { ok: true } | { ok: false; error: string };
  removeGroupMember: (groupId: string, userId: string) => { ok: true } | { ok: false; error: string };

  // Friends
  inviteFriend: (email: string, firstName?: string) => { ok: true; friend: User } | { ok: false; error: string };

  // Expenses & Settlements
  createExpense: (input: {
    groupId: string | null;
    description: string;
    costCents: number;
    currencyCode: string;
    categoryId: string;
    expenseDate: string;
    notes: string;
    splitMethod: Exclude<SplitMethod, 'settlement'>;
    repeatInterval: RepeatInterval;
    payers: { userId: string; paidCents: number }[];
    participants: SplitParticipantInput[];
  }) => { ok: true; expense: Expense } | { ok: false; error: string };
  updateExpense: (
    expenseId: string,
    input: {
      groupId: string | null;
      description: string;
      costCents: number;
      currencyCode: string;
      categoryId: string;
      expenseDate: string;
      notes: string;
      splitMethod: Exclude<SplitMethod, 'settlement'>;
      repeatInterval: RepeatInterval;
      payers: { userId: string; paidCents: number }[];
      participants: SplitParticipantInput[];
    }
  ) => { ok: true; expense: Expense } | { ok: false; error: string };
  deleteExpense: (expenseId: string) => void;
  restoreExpense: (expenseId: string) => void;
  recordSettlement: (input: {
    groupId: string | null;
    payerId: string;
    recipientId: string;
    amountCents: number;
    currencyCode: string;
    expenseDate: string;
    notes: string;
  }) => { ok: true; expense: Expense } | { ok: false; error: string };

  // Comments
  addComment: (expenseId: string, content: string) => { ok: true } | { ok: false; error: string };
  deleteComment: (commentId: string) => void;

  // Account & Demo
  updateAccount: (patch: Partial<Pick<User, 'firstName' | 'lastName' | 'defaultCurrency' | 'emailNotifications'>>) => void;
  resetDemoData: () => void;

  // Selectors
  getUserById: (id: string) => User | undefined;
  getGroupBalances: (groupId: string) => {
    memberNetByCurrency: Record<string, Record<string, number>>;
    transfersByCurrency: Record<string, Transfer[]>;
  };
  getFriendBalances: (friendId: string) => {
    netByCurrency: Record<string, number>;
    groupBreakdown: { groupId: string | null; groupName: string; netByCurrency: Record<string, number> }[];
  };
  getDashboardSummary: () => {
    totalOwedByCurrency: Record<string, number>;
    totalYouOweByCurrency: Record<string, number>;
    netByCurrency: Record<string, number>;
    friendBalances: { friend: User; netByCurrency: Record<string, number> }[];
  };
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(SEED_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.expenses)) {
          setState(parsed);
        }
      }
    } catch {
      // Fallback to seed state if storage is unavailable/corrupt
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = uid('toast');
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        dismissToast(id);
      }, 6000);
    },
    [dismissToast]
  );

  const currentUser = state.users.find((u) => u.id === state.currentUserId) ?? null;

  const getUserById = useCallback(
    (id: string) => state.users.find((u) => u.id === id),
    [state.users]
  );

  const appendActivity = (
    prev: AppState,
    action: ActivityAction,
    summary: string,
    groupId: string | null,
    expenseId: string | null
  ): AppState['activityLogs'] => {
    const actorId = prev.currentUserId ?? 'u-alex';
    return [
      {
        id: uid('act'),
        actorId,
        groupId,
        expenseId,
        action,
        summary,
        createdAt: new Date().toISOString(),
      },
      ...prev.activityLogs,
    ];
  };

  const ensureUserByEmail = (
    users: User[],
    email: string,
    firstName?: string
  ): { users: User[]; user: User; created: boolean } => {
    const normalized = email.trim().toLowerCase();
    const existing = users.find((u) => u.email.toLowerCase() === normalized);
    if (existing) return { users, user: existing, created: false };

    const inferredName = firstName?.trim() || normalized.split('@')[0] || 'Friend';
    const newUser: User = {
      id: uid('u'),
      firstName: inferredName.charAt(0).toUpperCase() + inferredName.slice(1),
      lastName: '',
      email: normalized,
      defaultCurrency: 'USD',
      status: 'invited',
      emailNotifications: {
        expenseAdded: true,
        expenseEdited: true,
        commentAdded: true,
        weeklySummary: false,
      },
    };
    return { users: [...users, newUser], user: newUser, created: true };
  };

  const signUp: StoreContextValue['signUp'] = ({ firstName, lastName, email, defaultCurrency }) => {
    const normalized = email.trim().toLowerCase();
    if (!firstName.trim() || !normalized.includes('@')) {
      return { ok: false, error: 'Enter a valid first name and email address.' };
    }
    const existing = state.users.find((u) => u.email.toLowerCase() === normalized);
    if (existing && existing.status === 'active') {
      return { ok: false, error: 'An account with this email already exists.' };
    }

    let claimedCount = 0;
    setState((prev) => {
      if (existing && existing.status === 'invited') {
        claimedCount = prev.groups.filter((g) => !g.deletedAt && g.memberIds.includes(existing.id)).length;
        return {
          ...prev,
          currentUserId: existing.id,
          users: prev.users.map((u) =>
            u.id === existing.id
              ? { ...u, firstName: firstName.trim(), lastName: lastName.trim(), defaultCurrency, status: 'active' }
              : u
          ),
          friendships: prev.friendships.map((f) =>
            f.userAId === existing.id || f.userBId === existing.id ? { ...f, status: 'accepted' } : f
          ),
        };
      }
      const newUser: User = {
        id: uid('u'),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: normalized,
        defaultCurrency,
        status: 'active',
        emailNotifications: {
          expenseAdded: true,
          expenseEdited: true,
          commentAdded: true,
          weeklySummary: false,
        },
      };
      return {
        ...prev,
        currentUserId: newUser.id,
        users: [...prev.users, newUser],
      };
    });

    return { ok: true, claimedCount };
  };

  const logIn: StoreContextValue['logIn'] = (email) => {
    const normalized = email.trim().toLowerCase();
    const user = state.users.find((u) => u.email.toLowerCase() === normalized && u.status === 'active');
    if (!user) return { ok: false, error: 'No active account found for that email. Try alex@example.com or sign up.' };
    setState((prev) => ({ ...prev, currentUserId: user.id }));
    return { ok: true };
  };

  const logOut = () => setState((prev) => ({ ...prev, currentUserId: null }));

  const createGroup: StoreContextValue['createGroup'] = ({ name, groupType, simplifyDebts: simplify, memberEmails }) => {
    if (!name.trim()) return { ok: false, error: 'Group name is required.' };
    if (!state.currentUserId) return { ok: false, error: 'You must be signed in.' };

    let createdGroup: Group | null = null;
    setState((prev) => {
      let nextUsers = [...prev.users];
      const memberIds = new Set<string>([prev.currentUserId!]);
      for (const rawEmail of memberEmails) {
        const clean = rawEmail.trim().toLowerCase();
        if (!clean || !clean.includes('@')) continue;
        const res = ensureUserByEmail(nextUsers, clean);
        nextUsers = res.users;
        memberIds.add(res.user.id);
      }

      const now = new Date().toISOString();
      const group: Group = {
        id: uid('g'),
        name: name.trim(),
        groupType,
        simplifyDebts: simplify,
        memberIds: Array.from(memberIds),
        createdById: prev.currentUserId!,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      createdGroup = group;
      const actor = nextUsers.find((u) => u.id === prev.currentUserId);
      return {
        ...prev,
        users: nextUsers,
        groups: [group, ...prev.groups],
        activityLogs: appendActivity(
          prev,
          'group_created',
          `${userDisplayName(actor)} created group "${group.name}"`,
          group.id,
          null
        ),
      };
    });

    return { ok: true, group: createdGroup! };
  };

  const updateGroup: StoreContextValue['updateGroup'] = (groupId, patch) => {
    setState((prev) => {
      const target = prev.groups.find((g) => g.id === groupId);
      if (!target) return prev;
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      const updated = prev.groups.map((g) =>
        g.id === groupId ? { ...g, ...patch, updatedAt: new Date().toISOString() } : g
      );
      return {
        ...prev,
        groups: updated,
        activityLogs: appendActivity(
          prev,
          'group_updated',
          `${userDisplayName(actor)} updated settings for "${patch.name ?? target.name}"`,
          groupId,
          null
        ),
      };
    });
  };

  const deleteGroup = (groupId: string) => {
    setState((prev) => {
      const target = prev.groups.find((g) => g.id === groupId);
      if (!target) return prev;
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      return {
        ...prev,
        groups: prev.groups.map((g) => (g.id === groupId ? { ...g, deletedAt: new Date().toISOString() } : g)),
        activityLogs: appendActivity(
          prev,
          'group_deleted',
          `${userDisplayName(actor)} deleted group "${target.name}"`,
          groupId,
          null
        ),
      };
    });
  };

  const restoreGroup = (groupId: string) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === groupId ? { ...g, deletedAt: null } : g)),
    }));
  };

  const addGroupMember: StoreContextValue['addGroupMember'] = (groupId, email) => {
    const clean = email.trim().toLowerCase();
    if (!clean.includes('@')) return { ok: false, error: 'Enter a valid email address.' };
    setState((prev) => {
      const res = ensureUserByEmail(prev.users, clean);
      return {
        ...prev,
        users: res.users,
        groups: prev.groups.map((g) =>
          g.id === groupId && !g.memberIds.includes(res.user.id)
            ? { ...g, memberIds: [...g.memberIds, res.user.id], updatedAt: new Date().toISOString() }
            : g
        ),
      };
    });
    return { ok: true };
  };

  const removeGroupMember: StoreContextValue['removeGroupMember'] = (groupId, userId) => {
    const balances = getGroupBalances(groupId);
    const hasNonZero = Object.values(balances.memberNetByCurrency).some(
      (byUser) => Math.abs(byUser[userId] ?? 0) > 0
    );
    if (hasNonZero) {
      return { ok: false, error: 'Cannot remove a member with an unsettled balance in this group.' };
    }
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, memberIds: g.memberIds.filter((id) => id !== userId) } : g
      ),
    }));
    return { ok: true };
  };

  const inviteFriend: StoreContextValue['inviteFriend'] = (email, firstName) => {
    const clean = email.trim().toLowerCase();
    if (!clean.includes('@')) return { ok: false, error: 'Enter a valid email address.' };
    if (!state.currentUserId) return { ok: false, error: 'You must be signed in.' };

    let invitedUser: User | null = null;
    setState((prev) => {
      const res = ensureUserByEmail(prev.users, clean, firstName);
      invitedUser = res.user;
      if (res.user.id === prev.currentUserId) return prev;
      const [userAId, userBId] = [prev.currentUserId!, res.user.id].sort();
      const exists = prev.friendships.some((f) => f.userAId === userAId && f.userBId === userBId && f.status !== 'removed');
      const nextFriendships = exists
        ? prev.friendships
        : [
            ...prev.friendships,
            {
              id: uid('f'),
              userAId,
              userBId,
              invitedById: prev.currentUserId!,
              status: res.user.status === 'active' ? ('accepted' as const) : ('pending' as const),
              createdAt: new Date().toISOString(),
            },
          ];
      const actor = res.users.find((u) => u.id === prev.currentUserId);
      return {
        ...prev,
        users: res.users,
        friendships: nextFriendships,
        activityLogs: appendActivity(
          prev,
          'friend_invited',
          `${userDisplayName(actor)} added ${userDisplayName(res.user)} as a friend`,
          null,
          null
        ),
      };
    });

    if (!invitedUser) return { ok: false, error: 'Unable to invite friend.' };
    return { ok: true, friend: invitedUser };
  };

  const createExpense: StoreContextValue['createExpense'] = (input) => {
    if (!input.description.trim()) return { ok: false, error: 'Description is required.' };
    if (!state.currentUserId) return { ok: false, error: 'You must be signed in.' };

    const computed = computeSplitShares({
      costCents: input.costCents,
      payers: input.payers,
      participants: input.participants,
      method: input.splitMethod,
    });
    if (!computed.ok) return computed;

    const now = new Date().toISOString();
    const expense: Expense = {
      id: uid('e'),
      groupId: input.groupId,
      description: input.description.trim(),
      costCents: input.costCents,
      currencyCode: input.currencyCode,
      categoryId: input.categoryId,
      expenseDate: input.expenseDate,
      notes: input.notes.trim(),
      splitMethod: input.splitMethod,
      isPayment: false,
      repeatInterval: input.repeatInterval,
      shares: computed.shares,
      createdById: state.currentUserId,
      updatedById: state.currentUserId,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      const group = input.groupId ? prev.groups.find((g) => g.id === input.groupId) : null;
      const suffix = group ? ` in ${group.name}` : '';
      return {
        ...prev,
        expenses: [expense, ...prev.expenses],
        activityLogs: appendActivity(
          prev,
          'expense_created',
          `${userDisplayName(actor)} added "${expense.description}" (${formatCents(expense.costCents, expense.currencyCode)})${suffix}`,
          input.groupId,
          expense.id
        ),
      };
    });

    return { ok: true, expense };
  };

  const updateExpense: StoreContextValue['updateExpense'] = (expenseId, input) => {
    if (!input.description.trim()) return { ok: false, error: 'Description is required.' };
    const computed = computeSplitShares({
      costCents: input.costCents,
      payers: input.payers,
      participants: input.participants,
      method: input.splitMethod,
    });
    if (!computed.ok) return computed;

    let updatedExpense: Expense | null = null;
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      const nextExpenses = prev.expenses.map((e) => {
        if (e.id !== expenseId) return e;
        updatedExpense = {
          ...e,
          groupId: input.groupId,
          description: input.description.trim(),
          costCents: input.costCents,
          currencyCode: input.currencyCode,
          categoryId: input.categoryId,
          expenseDate: input.expenseDate,
          notes: input.notes.trim(),
          splitMethod: input.splitMethod,
          repeatInterval: input.repeatInterval,
          shares: computed.shares,
          updatedById: prev.currentUserId ?? e.updatedById,
          updatedAt: new Date().toISOString(),
        };
        return updatedExpense;
      });
      return {
        ...prev,
        expenses: nextExpenses,
        activityLogs: appendActivity(
          prev,
          'expense_updated',
          `${userDisplayName(actor)} updated "${input.description.trim()}"`,
          input.groupId,
          expenseId
        ),
      };
    });

    return updatedExpense ? { ok: true, expense: updatedExpense } : { ok: false, error: 'Expense not found.' };
  };

  const deleteExpense = (expenseId: string) => {
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? { ...e, deletedAt: new Date().toISOString() } : e)),
        activityLogs: appendActivity(
          prev,
          'expense_deleted',
          `${userDisplayName(actor)} deleted "${target.description}"`,
          target.groupId,
          expenseId
        ),
      };
    });
  };

  const restoreExpense = (expenseId: string) => {
    setState((prev) => {
      const target = prev.expenses.find((e) => e.id === expenseId);
      if (!target) return prev;
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      return {
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === expenseId ? { ...e, deletedAt: null } : e)),
        activityLogs: appendActivity(
          prev,
          'expense_restored',
          `${userDisplayName(actor)} restored "${target.description}"`,
          target.groupId,
          expenseId
        ),
      };
    });
  };

  const recordSettlement: StoreContextValue['recordSettlement'] = ({
    groupId,
    payerId,
    recipientId,
    amountCents,
    currencyCode,
    expenseDate,
    notes,
  }) => {
    if (amountCents <= 0) return { ok: false, error: 'Settlement amount must be greater than zero.' };
    if (payerId === recipientId) return { ok: false, error: 'Payer and recipient must be different people.' };
    if (!state.currentUserId) return { ok: false, error: 'You must be signed in.' };

    const payer = getUserById(payerId);
    const recipient = getUserById(recipientId);
    const now = new Date().toISOString();
    const expense: Expense = {
      id: uid('pay'),
      groupId,
      description: `${payer?.firstName ?? 'Someone'} paid ${recipient?.firstName ?? 'Someone'}`,
      costCents: amountCents,
      currencyCode,
      categoryId: 'cat-general',
      expenseDate,
      notes: notes.trim(),
      splitMethod: 'settlement',
      isPayment: true,
      repeatInterval: 'none',
      shares: [
        { userId: payerId, paidCents: amountCents, owedCents: 0 },
        { userId: recipientId, paidCents: 0, owedCents: amountCents },
      ],
      createdById: state.currentUserId,
      updatedById: state.currentUserId,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      return {
        ...prev,
        expenses: [expense, ...prev.expenses],
        activityLogs: appendActivity(
          prev,
          'payment_recorded',
          `${userDisplayName(actor)} recorded a ${formatCents(amountCents, currencyCode)} payment (${payer?.firstName} → ${recipient?.firstName})`,
          groupId,
          expense.id
        ),
      };
    });

    return { ok: true, expense };
  };

  const addComment: StoreContextValue['addComment'] = (expenseId, content) => {
    if (!content.trim()) return { ok: false, error: 'Comment cannot be empty.' };
    if (!state.currentUserId) return { ok: false, error: 'You must be signed in.' };
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      const exp = prev.expenses.find((e) => e.id === expenseId);
      return {
        ...prev,
        comments: [
          ...prev.comments,
          {
            id: uid('c'),
            expenseId,
            userId: prev.currentUserId!,
            content: content.trim(),
            deletedAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
        activityLogs: appendActivity(
          prev,
          'comment_added',
          `${userDisplayName(actor)} commented on "${exp?.description ?? 'an expense'}"`,
          exp?.groupId ?? null,
          expenseId
        ),
      };
    });
    return { ok: true };
  };

  const deleteComment = (commentId: string) => {
    setState((prev) => ({
      ...prev,
      comments: prev.comments.map((c) => (c.id === commentId ? { ...c, deletedAt: new Date().toISOString() } : c)),
    }));
  };

  const updateAccount: StoreContextValue['updateAccount'] = (patch) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === prev.currentUserId ? { ...u, ...patch } : u)),
    }));
  };

  const resetDemoData = () => {
    setState(SEED_STATE);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_STATE));
    } catch {
      // ignore
    }
    pushToast({ variant: 'info', message: 'Demo workspace reset to initial seed data.' });
  };

  const getGroupBalances: StoreContextValue['getGroupBalances'] = useCallback(
    (groupId: string) => {
      const group = state.groups.find((g) => g.id === groupId);
      const groupExpenses = state.expenses.filter((e) => e.groupId === groupId && !e.deletedAt);
      const memberNetByCurrency: Record<string, Record<string, number>> = {};

      for (const exp of groupExpenses) {
        if (!memberNetByCurrency[exp.currencyCode]) memberNetByCurrency[exp.currencyCode] = {};
        const map = memberNetByCurrency[exp.currencyCode];
        for (const s of exp.shares) {
          map[s.userId] = (map[s.userId] ?? 0) + (s.paidCents - s.owedCents);
        }
      }

      const transfersByCurrency: Record<string, Transfer[]> = {};
      for (const [currencyCode, netMap] of Object.entries(memberNetByCurrency)) {
        const entries = Object.entries(netMap).map(([userId, netCents]) => ({ userId, netCents }));
        if (group?.simplifyDebts !== false) {
          transfersByCurrency[currencyCode] = simplifyDebts(entries, currencyCode);
        } else {
          // Pairwise non-simplified view: compute bilateral net per expense
          const pairwise = new Map<string, number>();
          for (const exp of groupExpenses.filter((e) => e.currencyCode === currencyCode)) {
            const payers = exp.shares.filter((s) => s.paidCents > s.owedCents);
            const debtors = exp.shares.filter((s) => s.owedCents > s.paidCents);
            const totalExcess = payers.reduce((a, p) => a + (p.paidCents - p.owedCents), 0);
            if (totalExcess === 0) continue;
            for (const d of debtors) {
              const owed = d.owedCents - d.paidCents;
              for (const p of payers) {
                const share = Math.round((owed * (p.paidCents - p.owedCents)) / totalExcess);
                const key = [d.userId, p.userId].sort().join('|');
                const sign = d.userId < p.userId ? 1 : -1;
                pairwise.set(key, (pairwise.get(key) ?? 0) + sign * share);
              }
            }
          }
          const transfers: Transfer[] = [];
          for (const [key, val] of pairwise.entries()) {
            if (val === 0) continue;
            const [u1, u2] = key.split('|');
            transfers.push({
              fromUserId: val > 0 ? u1 : u2,
              toUserId: val > 0 ? u2 : u1,
              amountCents: Math.abs(val),
              currencyCode,
            });
          }
          transfersByCurrency[currencyCode] = transfers;
        }
      }

      return { memberNetByCurrency, transfersByCurrency };
    },
    [state.expenses, state.groups]
  );

  const getFriendBalances: StoreContextValue['getFriendBalances'] = useCallback(
    (friendId: string) => {
      const me = state.currentUserId;
      if (!me) return { netByCurrency: {}, groupBreakdown: [] };

      const netByCurrency: Record<string, number> = {};
      const byGroup = new Map<string, { groupId: string | null; groupName: string; netByCurrency: Record<string, number> }>();

      // Direct non-group expenses between me and friend
      for (const exp of state.expenses) {
        if (exp.deletedAt) continue;
        const myShare = exp.shares.find((s) => s.userId === me);
        const friendShare = exp.shares.find((s) => s.userId === friendId);
        if (!myShare && !friendShare) continue;

        if (exp.groupId === null && myShare && friendShare) {
          // Bilateral net: if I paid more than I owed, friend owes me
          const myNet = myShare.paidCents - myShare.owedCents;
          const friendNet = friendShare.paidCents - friendShare.owedCents;
          const totalPos = exp.shares.reduce((a, s) => a + Math.max(0, s.paidCents - s.owedCents), 0);
          let delta = 0;
          if (myNet > 0 && friendNet < 0 && totalPos > 0) {
            delta = Math.round((-friendNet * myNet) / totalPos);
          } else if (friendNet > 0 && myNet < 0 && totalPos > 0) {
            delta = -Math.round((-myNet * friendNet) / totalPos);
          }
          if (delta !== 0) {
            netByCurrency[exp.currencyCode] = (netByCurrency[exp.currencyCode] ?? 0) + delta;
            const bucket = byGroup.get('__direct') ?? {
              groupId: null,
              groupName: 'Non-group expenses',
              netByCurrency: {},
            };
            bucket.netByCurrency[exp.currencyCode] = (bucket.netByCurrency[exp.currencyCode] ?? 0) + delta;
            byGroup.set('__direct', bucket);
          }
        }
      }

      // Shared groups: derive from group transfers
      for (const g of state.groups) {
        if (g.deletedAt || !g.memberIds.includes(me) || !g.memberIds.includes(friendId)) continue;
        const { transfersByCurrency } = getGroupBalances(g.id);
        for (const [currency, transfers] of Object.entries(transfersByCurrency)) {
          for (const t of transfers) {
            let delta = 0;
            if (t.fromUserId === friendId && t.toUserId === me) delta = t.amountCents;
            if (t.fromUserId === me && t.toUserId === friendId) delta = -t.amountCents;
            if (delta !== 0) {
              netByCurrency[currency] = (netByCurrency[currency] ?? 0) + delta;
              const bucket = byGroup.get(g.id) ?? { groupId: g.id, groupName: g.name, netByCurrency: {} };
              bucket.netByCurrency[currency] = (bucket.netByCurrency[currency] ?? 0) + delta;
              byGroup.set(g.id, bucket);
            }
          }
        }
      }

      return { netByCurrency, groupBreakdown: Array.from(byGroup.values()) };
    },
    [state.currentUserId, state.expenses, state.groups, getGroupBalances]
  );

  const getDashboardSummary: StoreContextValue['getDashboardSummary'] = useCallback(() => {
    const me = state.currentUserId;
    const totalOwedByCurrency: Record<string, number> = {};
    const totalYouOweByCurrency: Record<string, number> = {};
    const netByCurrency: Record<string, number> = {};

    if (!me) {
      return { totalOwedByCurrency, totalYouOweByCurrency, netByCurrency, friendBalances: [] };
    }

    const otherUsers = state.users.filter((u) => u.id !== me);
    const friendBalances = otherUsers.map((friend) => {
      const { netByCurrency: friendNet } = getFriendBalances(friend.id);
      for (const [currency, val] of Object.entries(friendNet)) {
        netByCurrency[currency] = (netByCurrency[currency] ?? 0) + val;
        if (val > 0) totalOwedByCurrency[currency] = (totalOwedByCurrency[currency] ?? 0) + val;
        if (val < 0) totalYouOweByCurrency[currency] = (totalYouOweByCurrency[currency] ?? 0) + Math.abs(val);
      }
      return { friend, netByCurrency: friendNet };
    });

    return { totalOwedByCurrency, totalYouOweByCurrency, netByCurrency, friendBalances };
  }, [state.currentUserId, state.users, getFriendBalances]);

  return (
    <StoreContext.Provider
      value={{
        state,
        hydrated,
        currentUser,
        toasts,
        pushToast,
        dismissToast,
        signUp,
        logIn,
        logOut,
        createGroup,
        updateGroup,
        deleteGroup,
        restoreGroup,
        addGroupMember,
        removeGroupMember,
        inviteFriend,
        createExpense,
        updateExpense,
        deleteExpense,
        restoreExpense,
        recordSettlement,
        addComment,
        deleteComment,
        updateAccount,
        resetDemoData,
        getUserById,
        getGroupBalances,
        getFriendBalances,
        getDashboardSummary,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
