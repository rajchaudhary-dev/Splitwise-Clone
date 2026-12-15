'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  formatCents,
  parseToCents,
  SUPPORTED_CURRENCIES,
  type SplitMethod,
} from '@/lib/ledger';
import { useStore, userDisplayName } from '@/lib/store';
import type { Expense, RepeatInterval } from '@/lib/types';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';

const SPLIT_TABS: { id: Exclude<SplitMethod, 'settlement'>; label: string }[] = [
  { id: 'equal', label: 'Equally' },
  { id: 'exact', label: 'Exact' },
  { id: 'percent', label: '%' },
  { id: 'shares', label: 'Shares' },
  { id: 'adjustment', label: '+/-' },
];

export function ExpenseModal({
  open,
  onClose,
  defaultGroupId = null,
  defaultFriendId,
  existingExpense,
}: {
  open: boolean;
  onClose: () => void;
  defaultGroupId?: string | null;
  defaultFriendId?: string;
  existingExpense?: Expense;
}) {
  const { state, currentUser, createExpense, updateExpense, pushToast } = useStore();
  const activeGroups = state.groups.filter((g) => !g.deletedAt);

  const [groupId, setGroupId] = useState<string | null>(defaultGroupId);
  const [description, setDescription] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [currencyCode, setCurrencyCode] = useState(currentUser?.defaultCurrency ?? 'USD');
  const [categoryId, setCategoryId] = useState('cat-general');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [repeatInterval, setRepeatInterval] = useState<RepeatInterval>('none');
  const [notes, setNotes] = useState('');

  const [splitMethod, setSplitMethod] = useState<Exclude<SplitMethod, 'settlement'>>('equal');
  const [multiPayer, setMultiPayer] = useState(false);
  const [singlePayerId, setSinglePayerId] = useState(currentUser?.id ?? 'u-alex');
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>({});
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [splitValues, setSplitValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (existingExpense) {
      setGroupId(existingExpense.groupId);
      setDescription(existingExpense.description);
      setAmountStr((existingExpense.costCents / 100).toFixed(2));
      setCurrencyCode(existingExpense.currencyCode);
      setCategoryId(existingExpense.categoryId);
      setExpenseDate(existingExpense.expenseDate);
      setRepeatInterval(existingExpense.repeatInterval);
      setNotes(existingExpense.notes);
      setSplitMethod(
        existingExpense.splitMethod === 'settlement' ? 'equal' : existingExpense.splitMethod
      );
      const payers = existingExpense.shares.filter((s) => s.paidCents > 0);
      setMultiPayer(payers.length > 1);
      setSinglePayerId(payers[0]?.userId ?? currentUser?.id ?? 'u-alex');
      const pMap: Record<string, string> = {};
      payers.forEach((p) => {
        pMap[p.userId] = (p.paidCents / 100).toFixed(2);
      });
      setPayerAmounts(pMap);
      const owedParticipants = existingExpense.shares.filter((s) => s.owedCents > 0);
      setSelectedUserIds(owedParticipants.map((s) => s.userId));
      const vMap: Record<string, string> = {};
      owedParticipants.forEach((s) => {
        if (existingExpense.splitMethod === 'exact') vMap[s.userId] = (s.owedCents / 100).toFixed(2);
      });
      setSplitValues(vMap);
    } else {
      setGroupId(defaultGroupId);
      setDescription('');
      setAmountStr('');
      setCurrencyCode(currentUser?.defaultCurrency ?? 'USD');
      setCategoryId('cat-general');
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setRepeatInterval('none');
      setNotes('');
      setSplitMethod('equal');
      setMultiPayer(false);
      setSinglePayerId(currentUser?.id ?? 'u-alex');
      setPayerAmounts({});
      setSplitValues({});

      if (defaultGroupId) {
        const g = state.groups.find((gr) => gr.id === defaultGroupId);
        setSelectedUserIds(g ? g.memberIds : currentUser ? [currentUser.id] : []);
      } else if (defaultFriendId && currentUser) {
        setSelectedUserIds([currentUser.id, defaultFriendId]);
      } else if (currentUser) {
        setSelectedUserIds(state.users.slice(0, 2).map((u) => u.id));
      }
    }
    setError('');
  }, [open, existingExpense, defaultGroupId, defaultFriendId, currentUser, state.groups, state.users]);

  const availableUsers = useMemo(() => {
    if (groupId) {
      const g = state.groups.find((gr) => gr.id === groupId);
      if (g) return state.users.filter((u) => g.memberIds.includes(u.id));
    }
    return state.users;
  }, [groupId, state.groups, state.users]);

  const handleGroupChange = (nextGroupId: string | null) => {
    setGroupId(nextGroupId);
    if (nextGroupId) {
      const g = state.groups.find((gr) => gr.id === nextGroupId);
      if (g) setSelectedUserIds(g.memberIds);
    }
  };

  const toggleParticipant = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const costCents = parseToCents(amountStr) ?? 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCost = parseToCents(amountStr);
    if (!parsedCost) {
      setError('Enter a valid amount greater than 0.00.');
      return;
    }

    const payers = multiPayer
      ? availableUsers
          .map((u) => ({
            userId: u.id,
            paidCents: parseToCents(payerAmounts[u.id] ?? '0') ?? 0,
          }))
          .filter((p) => p.paidCents > 0)
      : [{ userId: singlePayerId, paidCents: parsedCost }];

    const participants = selectedUserIds.map((userId) => {
      const raw = splitValues[userId] ?? '';
      if (splitMethod === 'exact' || splitMethod === 'adjustment') {
        const num = Number(raw || '0');
        return { userId, value: Math.round(num * 100) };
      }
      if (splitMethod === 'percent') {
        return { userId, value: Number(raw || '0') };
      }
      if (splitMethod === 'shares') {
        return { userId, value: Number(raw || '1') };
      }
      return { userId };
    });

    const payload = {
      groupId,
      description,
      costCents: parsedCost,
      currencyCode,
      categoryId,
      expenseDate,
      notes,
      splitMethod,
      repeatInterval,
      payers,
      participants,
    };

    const res = existingExpense
      ? updateExpense(existingExpense.id, payload)
      : createExpense(payload);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    pushToast({
      variant: 'success',
      message: existingExpense ? 'Expense updated.' : `Added "${res.expense.description}".`,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existingExpense ? 'Edit expense' : 'Add an expense'}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="exp-group" className="text-sm font-medium text-text">
              With group or friends
            </label>
            <select
              id="exp-group"
              value={groupId ?? ''}
              onChange={(e) => handleGroupChange(e.target.value || null)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              <option value="">Non-group (direct friends)</option>
              {activeGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="exp-category" className="text-sm font-medium text-text">
              Category
            </label>
            <select
              id="exp-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          label="Description"
          placeholder="e.g., Dinner, groceries, taxi"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <Input
              label="Total amount"
              prefixText={currencyCode}
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="exp-currency" className="text-sm font-medium text-text">
              Currency
            </label>
            <select
              id="exp-currency"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Paid by */}
        <div className="p-3 rounded-md bg-surface border border-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
              Paid by
            </span>
            <button
              type="button"
              onClick={() => setMultiPayer((v) => !v)}
              className="text-xs font-medium text-accent hover:underline"
            >
              {multiPayer ? 'Switch to single payer' : 'Multiple payers'}
            </button>
          </div>

          {!multiPayer ? (
            <select
              aria-label="Paid by"
              value={singlePayerId}
              onChange={(e) => setSinglePayerId(e.target.value)}
              className="w-full h-9 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              {availableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id === currentUser?.id ? 'You' : userDisplayName(u)}
                </option>
              ))}
            </select>
          ) : (
            <div className="space-y-2">
              {availableUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-text truncate">{userDisplayName(u)}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    aria-label={`Amount paid by ${userDisplayName(u)}`}
                    value={payerAmounts[u.id] ?? ''}
                    onChange={(e) =>
                      setPayerAmounts((prev) => ({ ...prev, [u.id]: e.target.value }))
                    }
                    className="w-28 h-8 px-2 bg-bg border border-border-input rounded-sm text-sm font-mono text-right"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Split method */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-text">Split method</span>
          <div
            role="tablist"
            aria-label="Split method"
            className="grid grid-cols-5 gap-1 p-1 rounded-sm bg-surface border border-border"
          >
            {SPLIT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={splitMethod === tab.id}
                onClick={() => setSplitMethod(tab.id)}
                className={`h-8 rounded-sm text-xs font-semibold transition-colors ${
                  splitMethod === tab.id
                    ? 'bg-bg text-text shadow-card'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="border border-border rounded-md divide-y divide-border">
            {availableUsers.map((u) => {
              const checked = selectedUserIds.includes(u.id);
              const equalPreview =
                splitMethod === 'equal' && checked && selectedUserIds.length > 0 && costCents > 0
                  ? formatCents(Math.round(costCents / selectedUserIds.length), currencyCode)
                  : null;

              return (
                <div key={u.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleParticipant(u.id)}
                      className="h-4 w-4 rounded-sm border-border-input text-accent"
                    />
                    <span className="text-sm text-text truncate">{userDisplayName(u)}</span>
                  </label>

                  {checked && splitMethod === 'equal' && (
                    <span className="text-xs font-mono text-text-muted">
                      {equalPreview ?? '—'}
                    </span>
                  )}

                  {checked && splitMethod !== 'equal' && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${splitMethod} value for ${userDisplayName(u)}`}
                        placeholder={splitMethod === 'shares' ? '1' : '0'}
                        value={splitValues[u.id] ?? ''}
                        onChange={(e) =>
                          setSplitValues((prev) => ({ ...prev, [u.id]: e.target.value }))
                        }
                        className="w-24 h-8 px-2 bg-bg border border-border-input rounded-sm text-sm font-mono text-right"
                      />
                      <span className="text-xs text-text-muted w-6">
                        {splitMethod === 'percent' ? '%' : splitMethod === 'shares' ? 'sh' : currencyCode}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="exp-repeat" className="text-sm font-medium text-text">
              Repeat
            </label>
            <select
              id="exp-repeat"
              value={repeatInterval}
              onChange={(e) => setRepeatInterval(e.target.value as RepeatInterval)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              <option value="none">Does not repeat</option>
              <option value="weekly">Weekly</option>
              <option value="fortnightly">Every 2 weeks</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>

        <Input
          label="Notes (optional)"
          placeholder="Receipt ref, order details, etc."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error && (
          <div className="p-3 rounded-sm bg-danger-surface text-danger text-xs font-medium" role="alert">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{existingExpense ? 'Save changes' : 'Save expense'}</Button>
        </div>
      </form>
    </Modal>
  );
}
