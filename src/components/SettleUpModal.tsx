'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ExternalLink } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { parseToPaise } from '@/lib/ledger';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';

export interface SettleMember {
  userId: string;
  fullName: string;
  upiId?: string | null;
}

export interface SettlePreset {
  fromUserId?: string;
  toUserId?: string;
  amountPaise?: number;
}

export function SettleUpModal({
  open,
  onClose,
  groupId,
  members,
  currentUserId,
  preset,
  onSettled,
}: {
  open: boolean;
  onClose: () => void;
  groupId: string;
  members: SettleMember[];
  currentUserId: string | null;
  preset?: SettlePreset | null;
  onSettled: () => void;
}) {
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setNote('');

    const defaultFrom =
      preset?.fromUserId ??
      (currentUserId && members.some((m) => m.userId === currentUserId)
        ? currentUserId
        : members[0]?.userId ?? '');

    const defaultTo =
      preset?.toUserId ?? (members.find((m) => m.userId !== defaultFrom)?.userId ?? '');

    setFromUserId(defaultFrom);
    setToUserId(defaultTo);
    setAmountInput(
      preset?.amountPaise && preset.amountPaise > 0
        ? (preset.amountPaise / 100).toFixed(2)
        : ''
    );
  }, [open, preset, members, currentUserId]);

  const recipient = members.find((m) => m.userId === toUserId);
  const parsedPaise = parseToPaise(amountInput);
  const canShowUpi = Boolean(
    open && recipient?.upiId && parsedPaise && fromUserId && toUserId && fromUserId !== toUserId
  );

  const upiUrl = canShowUpi
    ? `upi://pay?pa=${encodeURIComponent(recipient!.upiId!)}&pn=${encodeURIComponent(
        recipient!.fullName
      )}&am=${(parsedPaise! / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(
        note.trim() || 'EvenTab settlement'
      )}`
    : null;

  useEffect(() => {
    let active = true;
    if (!upiUrl) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(upiUrl, { width: 168, margin: 1 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [upiUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');

    if (!fromUserId || !toUserId) {
      setError('Select both payer and recipient.');
      return;
    }
    if (fromUserId === toUserId) {
      setError('Payer and recipient must differ.');
      return;
    }
    if (!parsedPaise) {
      setError('Enter a valid amount greater than ₹0.00.');
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setSaving(true);
    try {
      const { error: rpcErr } = await supabase.rpc('record_settlement', {
        p_group_id: groupId,
        p_from_user_id: fromUserId,
        p_to_user_id: toUserId,
        p_amount_paise: parsedPaise,
        p_note: note.trim(),
      });
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      onSettled();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Settle up" size="sm">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="text-xs text-text-muted">
          Records a full or partial payment in your group ledger. Confirm below after paying.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="settle-from" className="text-sm font-medium text-text">
              Who paid
            </label>
            <select
              id="settle-from"
              value={fromUserId}
              onChange={(e) => {
                setFromUserId(e.target.value);
                if (error) setError('');
              }}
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

          <div className="flex flex-col gap-1.5">
            <label htmlFor="settle-to" className="text-sm font-medium text-text">
              Paid to
            </label>
            <select
              id="settle-to"
              value={toUserId}
              onChange={(e) => {
                setToUserId(e.target.value);
                if (error) setError('');
              }}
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
        </div>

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
          label="Note (optional)"
          placeholder="UPI, cash..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
        />

        {upiUrl && (
          <div className="p-3.5 rounded-sm border border-border bg-bg space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text">Pay via UPI</span>
              <span className="font-mono text-text-muted">{recipient?.upiId}</span>
            </div>

            {/* Mobile: deep link button */}
            <a
              href={upiUrl}
              className="md:hidden inline-flex items-center justify-center gap-2 w-full h-11 rounded-sm bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover shadow-cap"
            >
              Open UPI app
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>

            {/* Desktop: QR code */}
            {qrDataUrl && (
              <div className="hidden md:flex items-center gap-4">
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code for ${recipient?.fullName}`}
                  width={120}
                  height={120}
                  className="rounded-sm border border-border bg-white p-1 shrink-0"
                />
                <p className="text-xs text-text-muted leading-relaxed">
                  Scan with any UPI app to pay {recipient?.fullName}. After paying, click{' '}
                  <strong className="font-semibold text-text">Record payment</strong> below.
                </p>
              </div>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Record payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
