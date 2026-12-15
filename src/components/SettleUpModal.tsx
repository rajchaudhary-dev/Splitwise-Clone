'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { parseToCents, SUPPORTED_CURRENCIES } from '@/lib/ledger';
import { useStore, userDisplayName } from '@/lib/store';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';

export function SettleUpModal({
  open,
  onClose,
  defaultGroupId = null,
  defaultPayerId,
  defaultRecipientId,
  defaultAmountCents,
  defaultCurrencyCode = 'USD',
}: {
  open: boolean;
  onClose: () => void;
  defaultGroupId?: string | null;
  defaultPayerId?: string;
  defaultRecipientId?: string;
  defaultAmountCents?: number;
  defaultCurrencyCode?: string;
}) {
  const { state, currentUser, recordSettlement, pushToast } = useStore();
  const [groupId, setGroupId] = useState<string | null>(defaultGroupId);
  const [payerId, setPayerId] = useState(defaultPayerId ?? currentUser?.id ?? 'u-alex');
  const [recipientId, setRecipientId] = useState(defaultRecipientId ?? 'u-sam');
  const [amountStr, setAmountStr] = useState(
    defaultAmountCents && defaultAmountCents > 0 ? (defaultAmountCents / 100).toFixed(2) : ''
  );
  const [currencyCode, setCurrencyCode] = useState(defaultCurrencyCode);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setGroupId(defaultGroupId);
    setPayerId(defaultPayerId ?? currentUser?.id ?? 'u-alex');
    setRecipientId(
      defaultRecipientId ??
        state.users.find((u) => u.id !== (defaultPayerId ?? currentUser?.id))?.id ??
        'u-sam'
    );
    setAmountStr(defaultAmountCents && defaultAmountCents > 0 ? (defaultAmountCents / 100).toFixed(2) : '');
    setCurrencyCode(defaultCurrencyCode);
    setError('');
  }, [open, defaultGroupId, defaultPayerId, defaultRecipientId, defaultAmountCents, defaultCurrencyCode, currentUser, state.users]);

  const activeGroups = state.groups.filter((g) => !g.deletedAt);

  const handleSwap = () => {
    setPayerId(recipientId);
    setRecipientId(payerId);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseToCents(amountStr);
    if (!amountCents) {
      setError('Enter a valid positive amount (e.g., 25.00).');
      return;
    }
    const res = recordSettlement({
      groupId,
      payerId,
      recipientId,
      amountCents,
      currencyCode,
      expenseDate,
      notes,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    pushToast({ variant: 'success', message: 'Payment recorded.' });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Record a settlement" size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-end gap-2">
          <div className="flex-1 flex flex-col gap-1.5">
            <label htmlFor="settle-payer" className="text-xs font-medium text-text-muted">
              Who paid
            </label>
            <select
              id="settle-payer"
              value={payerId}
              onChange={(e) => setPayerId(e.target.value)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {userDisplayName(u)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap payer and recipient"
            className="h-10 px-2.5 rounded-sm border border-border bg-surface hover:bg-surface-subtle text-text-muted hover:text-text"
          >
            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="flex-1 flex flex-col gap-1.5">
            <label htmlFor="settle-recipient" className="text-xs font-medium text-text-muted">
              Paid to
            </label>
            <select
              id="settle-recipient"
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {userDisplayName(u)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <Input
              label="Amount"
              prefixText={currencyCode}
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              error={error}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="settle-currency" className="text-sm font-medium text-text">
              Currency
            </label>
            <select
              id="settle-currency"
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

        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="settle-group" className="text-sm font-medium text-text">
              Group (optional)
            </label>
            <select
              id="settle-group"
              value={groupId ?? ''}
              onChange={(e) => setGroupId(e.target.value || null)}
              className="h-10 px-2.5 bg-bg border border-border-input rounded-sm text-sm text-text"
            >
              <option value="">Non-group balance</option>
              {activeGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          label="Notes (optional)"
          placeholder="e.g., Bank transfer / cash"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Record payment</Button>
        </div>
      </form>
    </Modal>
  );
}
