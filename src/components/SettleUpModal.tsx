'use client';

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink } from 'lucide-react';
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

const UPI_ID_REGEX = /^[\w.\-]+@[\w.\-]+$/;

function paiseToDecimalString(paise: number): string {
  const whole = Math.floor(paise / 100);
  const frac = String(paise % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

export function SettleUpModal({
  open,
  onClose,
  groupId,
  groupName,
  members,
  currentUserId,
  preset,
  onSettled,
}: {
  open: boolean;
  onClose: () => void;
  groupId: string;
  groupName?: string;
  members: SettleMember[];
  currentUserId: string | null;
  preset?: SettlePreset | null;
  onSettled: () => void;
}) {
  const [fromUserId, setFromUserId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [qrSvgDataUri, setQrSvgDataUri] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setNote('');
    setCopiedUpi(false);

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
        ? paiseToDecimalString(preset.amountPaise)
        : ''
    );
  }, [open, preset, members, currentUserId]);

  const recipient = members.find((m) => m.userId === toUserId);
  const rawUpi = recipient?.upiId?.trim() ?? '';
  const validUpiId = rawUpi && UPI_ID_REGEX.test(rawUpi) ? rawUpi : null;
  const parsedPaise = parseToPaise(amountInput);

  const upiUrl = useMemo(() => {
    if (!open || !validUpiId || !recipient || !fromUserId || !toUserId || fromUserId === toUserId) {
      return null;
    }
    if (!parsedPaise || parsedPaise <= 0) {
      return null;
    }

    const rawTn = note.trim() || (groupName ? `EvenTab - ${groupName}` : 'EvenTab settlement');
    const tn = rawTn.slice(0, 80);

    return `upi://pay?pa=${validUpiId}&pn=${encodeURIComponent(
      recipient.fullName
    )}&am=${paiseToDecimalString(parsedPaise)}&cu=INR&tn=${encodeURIComponent(tn)}`;
  }, [open, validUpiId, recipient, fromUserId, toUserId, parsedPaise, note, groupName]);

  useEffect(() => {
    let active = true;
    if (!upiUrl) {
      setQrSvgDataUri(null);
      return;
    }
    QRCode.toString(upiUrl, { type: 'svg', width: 144, margin: 1 })
      .then((svg) => {
        if (active) {
          setQrSvgDataUri(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
        }
      })
      .catch(() => {
        if (active) setQrSvgDataUri(null);
      });
    return () => {
      active = false;
    };
  }, [upiUrl]);

  const handleCopyUpi = async () => {
    if (!validUpiId) return;
    await navigator.clipboard.writeText(validUpiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="settle-from" className="text-[14px] font-semibold text-text">
              Who paid
            </label>
            <select
              id="settle-from"
              value={fromUserId}
              onChange={(e) => {
                setFromUserId(e.target.value);
                if (error) setError('');
              }}
              className="h-10 px-3 bg-bg border border-border-input rounded-[6px] text-[14px] text-text focus:outline-none focus:ring-2 focus:ring-accent"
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
            <label htmlFor="settle-to" className="text-[14px] font-semibold text-text">
              Paid to
            </label>
            <select
              id="settle-to"
              value={toUserId}
              onChange={(e) => {
                setToUserId(e.target.value);
                setCopiedUpi(false);
                if (error) setError('');
              }}
              className="h-10 px-3 bg-bg border border-border-input rounded-[6px] text-[14px] text-text focus:outline-none focus:ring-2 focus:ring-accent"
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

        {validUpiId && fromUserId !== toUserId && (
          <div className="p-3.5 rounded-[6px] border border-border space-y-3">
            <div className="flex items-center justify-between gap-2 text-[14px]">
              <div className="min-w-0">
                <span className="text-text-muted">UPI ID: </span>
                <span className="font-semibold text-text break-all">{validUpiId}</span>
              </div>
              <Button size="sm" variant="secondary" onClick={handleCopyUpi}>
                {copiedUpi ? (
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
            </div>

            {upiUrl ? (
              <>
                <a
                  href={upiUrl}
                  className="md:hidden inline-flex items-center justify-center gap-2 w-full h-10 px-4 rounded-[6px] border border-border text-[14px] font-semibold text-text hover:bg-surface-subtle transition-colors"
                >
                  Pay via UPI app
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>

                {qrSvgDataUri && (
                  <div className="hidden md:flex items-center gap-4">
                    <img
                      src={qrSvgDataUri}
                      alt={`UPI QR code for ${recipient?.fullName}`}
                      width={120}
                      height={120}
                      className="rounded-[6px] border border-border bg-white p-1 shrink-0"
                    />
                    <p className="text-[14px] text-text-muted">
                      Scan with any UPI app to pay {recipient?.fullName}.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-[14px] text-text-muted">
                Enter an amount above ₹0.00 to generate a UPI payment link and QR code.
              </p>
            )}

            <p className="text-[14px] text-text-muted">
              Paying via UPI does not auto-record the settlement—click Record payment below.
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="text-[14px] text-danger bg-danger-surface rounded-[6px] px-3 py-2">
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
