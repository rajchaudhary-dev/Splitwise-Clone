export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares' | 'adjustment' | 'settlement';

export interface SplitParticipantInput {
  userId: string;
  /** Value meaning depends on method:
   * - equal: ignored (all included participants split equally)
   * - exact: cents
   * - percent: percentage 0..100 (supports up to 2 decimal places, e.g. 33.33)
   * - shares: positive weight (e.g. 1, 2, 1.5)
   * - adjustment: signed cents (+/-) added to equal remainder
   */
  value?: number;
}

export interface ComputedShare {
  userId: string;
  paidCents: number;
  owedCents: number;
}

export interface Transfer {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
  currencyCode: string;
}

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
] as const;

export function parseToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

export function formatCents(cents: number, currencyCode = 'USD'): string {
  const abs = Math.abs(cents) / 100;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents < 0 ? -abs : abs);
  } catch {
    return `${currencyCode} ${(cents / 100).toFixed(2)}`;
  }
}

function distributeRemainder(
  baseShares: { userId: string; cents: number }[],
  targetCents: number
): Map<string, number> {
  const sorted = [...baseShares].sort((a, b) => a.userId.localeCompare(b.userId));
  const sum = sorted.reduce((acc, s) => acc + s.cents, 0);
  let remainder = targetCents - sum;
  const result = new Map<string, number>(sorted.map((s) => [s.userId, s.cents]));

  if (sorted.length === 0) return result;
  const step = remainder >= 0 ? 1 : -1;
  let i = 0;
  while (remainder !== 0) {
    const item = sorted[i % sorted.length];
    const current = result.get(item.userId) ?? 0;
    if (step > 0 || current > 0) {
      result.set(item.userId, current + step);
      remainder -= step;
    }
    i++;
    if (i > sorted.length * 1000) break;
  }
  return result;
}

export function computeSplitShares(params: {
  costCents: number;
  payers: { userId: string; paidCents: number }[];
  participants: SplitParticipantInput[];
  method: Exclude<SplitMethod, 'settlement'>;
}): { ok: true; shares: ComputedShare[] } | { ok: false; error: string } {
  const { costCents, payers, participants, method } = params;
  if (costCents <= 0) return { ok: false, error: 'Amount must be greater than zero.' };
  if (payers.length === 0) return { ok: false, error: 'Select at least one payer.' };
  if (participants.length === 0) return { ok: false, error: 'Select at least one participant.' };

  const paidTotal = payers.reduce((acc, p) => acc + p.paidCents, 0);
  if (paidTotal !== costCents) {
    return {
      ok: false,
      error: `Payer amounts (${(paidTotal / 100).toFixed(2)}) must equal total (${(costCents / 100).toFixed(2)}).`,
    };
  }

  let owedMap = new Map<string, number>();

  if (method === 'equal') {
    const base = Math.floor(costCents / participants.length);
    owedMap = distributeRemainder(
      participants.map((p) => ({ userId: p.userId, cents: base })),
      costCents
    );
  } else if (method === 'exact') {
    const sum = participants.reduce((acc, p) => acc + Math.round(p.value ?? 0), 0);
    if (sum !== costCents) {
      return {
        ok: false,
        error: `Exact split (${(sum / 100).toFixed(2)}) must equal total (${(costCents / 100).toFixed(2)}).`,
      };
    }
    participants.forEach((p) => owedMap.set(p.userId, Math.round(p.value ?? 0)));
  } else if (method === 'percent') {
    const totalPct = participants.reduce((acc, p) => acc + (p.value ?? 0), 0);
    if (Math.abs(totalPct - 100) > 0.01) {
      return { ok: false, error: `Percentages must add up to 100% (currently ${totalPct.toFixed(1)}%).` };
    }
    const raw = participants.map((p) => ({
      userId: p.userId,
      cents: Math.floor((costCents * (p.value ?? 0)) / 100),
    }));
    owedMap = distributeRemainder(raw, costCents);
  } else if (method === 'shares') {
    const totalShares = participants.reduce((acc, p) => acc + (p.value ?? 0), 0);
    if (totalShares <= 0) {
      return { ok: false, error: 'Total shares must be greater than zero.' };
    }
    const raw = participants.map((p) => ({
      userId: p.userId,
      cents: Math.floor((costCents * (p.value ?? 0)) / totalShares),
    }));
    owedMap = distributeRemainder(raw, costCents);
  } else if (method === 'adjustment') {
    const adjSum = participants.reduce((acc, p) => acc + Math.round(p.value ?? 0), 0);
    const remaining = costCents - adjSum;
    if (remaining < 0) {
      return { ok: false, error: 'Adjustments exceed the total expense amount.' };
    }
    const baseEqual = Math.floor(remaining / participants.length);
    const baseMap = distributeRemainder(
      participants.map((p) => ({ userId: p.userId, cents: baseEqual })),
      remaining
    );
    for (const p of participants) {
      const val = (baseMap.get(p.userId) ?? 0) + Math.round(p.value ?? 0);
      if (val < 0) return { ok: false, error: 'A participant cannot owe a negative amount.' };
      owedMap.set(p.userId, val);
    }
  }

  const paidMap = new Map<string, number>();
  for (const p of payers) {
    paidMap.set(p.userId, (paidMap.get(p.userId) ?? 0) + p.paidCents);
  }

  const allUserIds = Array.from(new Set([...paidMap.keys(), ...owedMap.keys()]));
  const shares: ComputedShare[] = allUserIds
    .map((userId) => ({
      userId,
      paidCents: paidMap.get(userId) ?? 0,
      owedCents: owedMap.get(userId) ?? 0,
    }))
    .filter((s) => s.paidCents > 0 || s.owedCents > 0);

  return { ok: true, shares };
}

/**
 * Greedy minimum-cash-flow debt simplification per currency.
 * Preserves every member's exact net balance while minimizing transfer count.
 */
export function simplifyDebts(
  netBalances: { userId: string; netCents: number }[],
  currencyCode: string
): Transfer[] {
  const debtors = netBalances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ userId: b.userId, amount: -b.netCents }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = netBalances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ userId: b.userId, amount: b.netCents }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settle = Math.min(debtor.amount, creditor.amount);

    if (settle > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountCents: settle,
        currencyCode,
      });
    }

    debtor.amount -= settle;
    creditor.amount -= settle;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transfers;
}
