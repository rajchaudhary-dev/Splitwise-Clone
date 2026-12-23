export type SplitType = 'equal' | 'exact' | 'percent';

export interface SplitParticipantInput {
  userId: string;
  /**
   * - equal: ignored (all participants split equally)
   * - exact: integer paise
   * - percent: percentage 0..100 (up to 2 decimal places)
   */
  value?: number;
}

export interface ComputedSplit {
  userId: string;
  amountPaise: number;
}

export interface SimplifiedTransfer {
  fromUserId: string;
  toUserId: string;
  amountPaise: number;
}

/**
 * Parses a rupee string (e.g. "125.50" or "1,200") into integer paise.
 * Returns null for invalid, zero, or negative inputs.
 */
export function parseToPaise(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

/**
 * Formats integer paise in INR (₹).
 */
export function formatPaise(paise: number): string {
  const absRupees = Math.abs(paise) / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absRupees);
  return paise < 0 ? `-${formatted}` : formatted;
}

/**
 * Formats an ISO date or timestamp consistently in en-IN (e.g. "30 Dec 2026").
 */
export function formatDateIN(
  input: string | Date,
  opts: { includeYear?: boolean; includeTime?: boolean } = {}
): string {
  const { includeYear = true, includeTime = false } = opts;
  const date =
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)
      ? new Date(`${input}T00:00:00`)
      : new Date(input);

  if (includeTime) {
    return date.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' } : {}),
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

/**
 * Distributes leftover paise 1 paisa at a time in deterministic userId ascending order
 * so splits always sum exactly to targetPaise.
 */
function distributeRemainder(
  baseShares: { userId: string; paise: number }[],
  targetPaise: number
): ComputedSplit[] {
  const sorted = [...baseShares].sort((a, b) => a.userId.localeCompare(b.userId));
  const sum = sorted.reduce((acc, s) => acc + s.paise, 0);
  let remainder = targetPaise - sum;
  const map = new Map<string, number>(sorted.map((s) => [s.userId, s.paise]));

  if (sorted.length === 0) return [];
  const step = remainder >= 0 ? 1 : -1;
  let i = 0;
  while (remainder !== 0) {
    const item = sorted[i % sorted.length];
    const current = map.get(item.userId) ?? 0;
    if (step > 0 || current > 0) {
      map.set(item.userId, current + step);
      remainder -= step;
    }
    i++;
    if (i > sorted.length * 1000) break;
  }

  return sorted.map((s) => ({
    userId: s.userId,
    amountPaise: map.get(s.userId) ?? 0,
  }));
}

/**
 * Computes integer-paise splits for equal, exact, or percent modes.
 */
export function computeSplits(params: {
  amountPaise: number;
  participants: SplitParticipantInput[];
  splitType: SplitType;
}): { ok: true; splits: ComputedSplit[] } | { ok: false; error: string } {
  const { amountPaise, participants, splitType } = params;
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return { ok: false, error: 'Amount must be greater than ₹0.00.' };
  }
  if (participants.length === 0) {
    return { ok: false, error: 'Select at least one participant.' };
  }

  const seen = new Set<string>();
  for (const p of participants) {
    if (seen.has(p.userId)) {
      return { ok: false, error: 'Duplicate participant in split.' };
    }
    seen.add(p.userId);
  }

  if (splitType === 'equal') {
    const base = Math.floor(amountPaise / participants.length);
    const splits = distributeRemainder(
      participants.map((p) => ({ userId: p.userId, paise: base })),
      amountPaise
    );
    return { ok: true, splits };
  }

  if (splitType === 'exact') {
    const raw = participants.map((p) => ({
      userId: p.userId,
      paise: Math.round(p.value ?? 0),
    }));
    if (raw.some((r) => r.paise < 0)) {
      return { ok: false, error: 'Split amounts cannot be negative.' };
    }
    const sum = raw.reduce((acc, r) => acc + r.paise, 0);
    if (sum !== amountPaise) {
      return {
        ok: false,
        error: `Exact splits (${formatPaise(sum)}) must equal total (${formatPaise(amountPaise)}).`,
      };
    }
    return {
      ok: true,
      splits: raw
        .sort((a, b) => a.userId.localeCompare(b.userId))
        .map((r) => ({ userId: r.userId, amountPaise: r.paise })),
    };
  }

  // percent
  const totalPct = participants.reduce((acc, p) => acc + (p.value ?? 0), 0);
  if (participants.some((p) => (p.value ?? 0) < 0)) {
    return { ok: false, error: 'Percentages cannot be negative.' };
  }
  if (Math.abs(totalPct - 100) > 0.01) {
    return {
      ok: false,
      error: `Percentages must add up to 100% (currently ${totalPct.toFixed(2)}%).`,
    };
  }
  const raw = participants.map((p) => ({
    userId: p.userId,
    paise: Math.floor((amountPaise * (p.value ?? 0)) / 100),
  }));
  const splits = distributeRemainder(raw, amountPaise);
  return { ok: true, splits };
}

/**
 * Greedy O(N log N) debt simplification producing at most N - 1 transfers
 * while preserving every member's exact net balance in integer paise.
 */
export function simplifyDebts(
  balances: { userId: string; netPaise: number }[]
): SimplifiedTransfer[] {
  const creditors = balances
    .filter((b) => b.netPaise > 0)
    .map((b) => ({ userId: b.userId, amount: b.netPaise }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const debtors = balances
    .filter((b) => b.netPaise < 0)
    .map((b) => ({ userId: b.userId, amount: Math.abs(b.netPaise) }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const transfers: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settled = Math.min(debtor.amount, creditor.amount);

    if (settled > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountPaise: settled,
      });
    }

    debtor.amount -= settled;
    creditor.amount -= settled;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transfers;
}
