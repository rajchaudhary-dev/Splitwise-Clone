'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  computeSplits,
  formatPaise,
  parseToPaise,
  type SplitType,
} from '@/lib/ledger';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';

const isZeroOrEmptyAmount = (raw: string): boolean => {
  const t = raw.trim();
  return t === '' || /^0+(\.0{1,2})?$/.test(t);
};

export interface ExpenseMember {
  userId: string;
  fullName: string;
}

export interface EditableExpense {
  id: string;
  description: string;
  amount_paise: number;
  paid_by: string;
  split_type: SplitType;
  expense_date: string;
  splits: { user_id: string; amount_paise: number }[];
}

export function ExpenseModal({
  open,
  onClose,
  groupId,
  members,
  currentUserId,
  expense,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  groupId: string;
  members: ExpenseMember[];
  currentUserId: string | null;
  expense?: EditableExpense | null;
  onSaved: () => void;
}) {
  const isEdit = Boolean(expense);

  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);

    if (expense) {
      setDescription(expense.description);
      setAmountInput((expense.amount_paise / 100).toFixed(2));
      setExpenseDate(expense.expense_date);
      setPaidBy(expense.paid_by);
      setSplitType(expense.split_type);

      const splitMap = new Map(expense.splits.map((s) => [s.user_id, s.amount_paise]));
      const nextIncluded: Record<string, boolean> = {};
      const nextValues: Record<string, string> = {};

      for (const m of members) {
        const hasSplit = splitMap.has(m.userId);
        nextIncluded[m.userId] = hasSplit;
        const amt = splitMap.get(m.userId) ?? 0;
        if (expense.split_type === 'exact') {
          nextValues[m.userId] = hasSplit ? (amt / 100).toFixed(2) : '';
        } else if (expense.split_type === 'percent') {
          const pct = expense.amount_paise > 0 ? (amt * 100) / expense.amount_paise : 0;
          nextValues[m.userId] = hasSplit ? pct.toFixed(2).replace(/\.00$/, '') : '';
        } else {
          nextValues[m.userId] = '';
        }
      }
      setIncluded(nextIncluded);
      setCustomValues(nextValues);
    } else {
      setDescription('');
      setAmountInput('');
      setExpenseDate(new Date().toISOString().slice(0, 10));
      setPaidBy(
        currentUserId && members.some((m) => m.userId === currentUserId)
          ? currentUserId
          : members[0]?.userId ?? ''
      );
      setSplitType('equal');
      const allIncluded: Record<string, boolean> = {};
      for (const m of members) allIncluded[m.userId] = true;
      setIncluded(allIncluded);
      setCustomValues({});
    }
  }, [open, expense, members, currentUserId]);

  const parsedAmountPaise = parseToPaise(amountInput);

  const previewResult = useMemo(() => {
    if (!parsedAmountPaise) return null;
    const selectedMembers = members.filter((m) => included[m.userId]);
    const participants = selectedMembers.map((m) => {
      if (splitType === 'exact') {
        const trimmed = (customValues[m.userId] ?? '').trim();
        if (isZeroOrEmptyAmount(trimmed)) {
          return { userId: m.userId, value: 0 };
        }
        const p = parseToPaise(trimmed);
        return { userId: m.userId, value: p ?? -1 };
      }
      if (splitType === 'percent') {
        const trimmed = (customValues[m.userId] ?? '').trim();
        if (trimmed === '') return { userId: m.userId, value: 0 };
        const n = Number(trimmed);
        return { userId: m.userId, value: Number.isFinite(n) ? n : -1 };
      }
      return { userId: m.userId };
    });

    return computeSplits({
      amountPaise: parsedAmountPaise,
      participants,
      splitType,
    });
  }, [parsedAmountPaise, members, included, customValues, splitType]);

  const handleToggleMember = (userId: string) => {
    setIncluded((prev) => ({ ...prev, [userId]: !prev[userId] }));
    if (error) setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || deleting) return;
    setError('');

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError('Enter a description.');
      return;
    }
    if (!parsedAmountPaise) {
      setError('Enter a valid amount greater than ₹0.00.');
      return;
    }
    if (!paidBy) {
      setError('Select who paid.');
      return;
    }

    const selectedMembers = members.filter((m) => included[m.userId]);
    if (selectedMembers.length === 0) {
      setError('Select at least one person to split with.');
      return;
    }

    if (splitType === 'exact') {
      for (const m of selectedMembers) {
        const raw = customValues[m.userId] ?? '';
        if (!isZeroOrEmptyAmount(raw) && parseToPaise(raw) === null) {
          setError(`Enter a valid ₹ amount for ${m.fullName}.`);
          return;
        }
      }
    }

    if (!previewResult || !previewResult.ok) {
      setError(previewResult?.error ?? 'Check split amounts.');
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setSaving(true);
    try {
      const { error: rpcErr } = await supabase.rpc('upsert_expense', {
        p_expense_id: expense?.id ?? null,
        p_group_id: groupId,
        p_description: trimmedDesc,
        p_amount_paise: parsedAmountPaise,
        p_paid_by: paidBy,
        p_split_type: splitType,
        p_expense_date: expenseDate || new Date().toISOString().slice(0, 10),
        p_splits: previewResult.splits.map((s) => ({
          user_id: s.userId,
          amount_paise: s.amountPaise,
        })),
      });

      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }

      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!expense || deleting || saving) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    setError('');
    setDeleting(true);
    try {
      const { error: rpcErr } = await supabase.rpc('delete_expense', {
        p_expense_id: expense.id,
      });
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      onSaved();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const previewMap = new Map(
    previewResult && previewResult.ok
      ? previewResult.splits.map((s) => [s.userId, s.amountPaise])
      : []
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit expense' : 'Add an expense'}
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Description"
          placeholder="Dinner, cab, groceries..."
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (error) setError('');
          }}
          maxLength={200}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Amount"
            prefixText="₹"
            inputMode="decimal"
            placeholder="0.00"
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              if (error) setError('');
            }}
            required
          />
          <Input
            label="Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="expense-paid-by" className="text-sm font-medium text-text">
            Paid by
          </label>
          <select
            id="expense-paid-by"
            value={paidBy}
            onChange={(e) => setPaidBy(e.target.value)}
            className="h-11 md:h-10 px-3 bg-bg border border-border-input rounded-sm text-sm text-text focus:outline-none focus:border-accent"
          >
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName}
                {m.userId === currentUserId ? ' (you)' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Split type selector */}
        <div className="space-y-2">
          <span className="text-sm font-medium text-text block">Split method</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-sm bg-surface border border-border">
            {(
              [
                { id: 'equal', label: 'Equal' },
                { id: 'exact', label: 'Exact (₹)' },
                { id: 'percent', label: 'Percent (%)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSplitType(tab.id);
                  if (error) setError('');
                }}
                className={`h-9 rounded-sm text-xs font-semibold transition-colors ${
                  splitType === tab.id
                    ? 'bg-bg text-accent shadow-card'
                    : 'text-text-muted hover:text-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Participants list */}
        <div className="space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-text-muted block">
            Split between
          </span>
          <ul className="divide-y divide-border border border-border rounded-sm max-h-52 overflow-y-auto">
            {members.map((m) => {
              const checked = Boolean(included[m.userId]);
              const previewAmt = previewMap.get(m.userId);
              return (
                <li
                  key={m.userId}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-sm"
                >
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleMember(m.userId)}
                      className="w-4 h-4 accent-accent rounded-sm shrink-0"
                    />
                    <span className="truncate text-text">
                      {m.fullName}
                      {m.userId === currentUserId ? ' (you)' : ''}
                    </span>
                  </label>

                  {checked && splitType === 'equal' && (
                    <span className="font-mono text-xs tabular-nums text-text-muted shrink-0">
                      {previewAmt !== undefined ? formatPaise(previewAmt) : '—'}
                    </span>
                  )}

                  {checked && splitType === 'exact' && (
                    <div className="w-28 shrink-0">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Exact amount for ${m.fullName}`}
                        placeholder="0.00"
                        value={customValues[m.userId] ?? ''}
                        onChange={(e) => {
                          setCustomValues((prev) => ({ ...prev, [m.userId]: e.target.value }));
                          if (error) setError('');
                        }}
                        className="w-full h-8 px-2 bg-bg border border-border-input rounded-sm font-mono text-xs text-right text-text"
                      />
                    </div>
                  )}

                  {checked && splitType === 'percent' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Percentage for ${m.fullName}`}
                        placeholder="0"
                        value={customValues[m.userId] ?? ''}
                        onChange={(e) => {
                          setCustomValues((prev) => ({ ...prev, [m.userId]: e.target.value }));
                          if (error) setError('');
                        }}
                        className="w-20 h-8 px-2 bg-bg border border-border-input rounded-sm font-mono text-xs text-right text-text"
                      />
                      <span className="text-xs text-text-muted">%</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {previewResult && !previewResult.ok && parsedAmountPaise && (
            <p className="text-xs text-danger">{previewResult.error}</p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
          <div>
            {isEdit && !confirmDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                disabled={saving || deleting}
              >
                <Trash2 className="w-4 h-4 shrink-0 text-danger" aria-hidden="true" />
                Delete
              </Button>
            )}
            {isEdit && confirmDelete && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={deleting}
                  onClick={handleDelete}
                >
                  Confirm delete
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving || deleting}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={deleting}>
              {isEdit ? 'Save changes' : 'Add expense'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
