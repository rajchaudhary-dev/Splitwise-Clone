import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { computeSplitShares, parseToCents, simplifyDebts } = require('../.test-dist/ledger.js');

test('parseToCents parses valid currency strings accurately', () => {
  assert.equal(parseToCents('10.00'), 1000);
  assert.equal(parseToCents('1,234.56'), 123456);
  assert.equal(parseToCents('0.01'), 1);
  assert.equal(parseToCents('0.00'), null);
  assert.equal(parseToCents('-5.00'), null);
  assert.equal(parseToCents('abc'), null);
});

test('F02-E1: equal 3-way split of $10.00 preserves exact 1000 cents', () => {
  const res = computeSplitShares({
    costCents: 1000,
    payers: [{ userId: 'u-1', paidCents: 1000 }],
    participants: [{ userId: 'u-1' }, { userId: 'u-2' }, { userId: 'u-3' }],
    method: 'equal',
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const totalOwed = res.shares.reduce((a, s) => a + s.owedCents, 0);
  const totalPaid = res.shares.reduce((a, s) => a + s.paidCents, 0);
  assert.equal(totalOwed, 1000);
  assert.equal(totalPaid, 1000);
  assert.deepEqual(
    res.shares.map((s) => s.owedCents).sort((a, b) => b - a),
    [334, 333, 333]
  );
});

test('F02-E2: exact, percent, shares, and adjustment splits all sum to costCents', () => {
  const exact = computeSplitShares({
    costCents: 5000,
    payers: [{ userId: 'u-1', paidCents: 5000 }],
    participants: [
      { userId: 'u-1', value: 1500 },
      { userId: 'u-2', value: 3500 },
    ],
    method: 'exact',
  });
  assert.equal(exact.ok, true);

  const pct = computeSplitShares({
    costCents: 10000,
    payers: [{ userId: 'u-1', paidCents: 10000 }],
    participants: [
      { userId: 'u-1', value: 33.33 },
      { userId: 'u-2', value: 33.33 },
      { userId: 'u-3', value: 33.34 },
    ],
    method: 'percent',
  });
  assert.equal(pct.ok, true);
  if (pct.ok) {
    assert.equal(pct.shares.reduce((a, s) => a + s.owedCents, 0), 10000);
  }

  const shares = computeSplitShares({
    costCents: 9000,
    payers: [{ userId: 'u-1', paidCents: 9000 }],
    participants: [
      { userId: 'u-1', value: 2 },
      { userId: 'u-2', value: 1 },
    ],
    method: 'shares',
  });
  assert.equal(shares.ok, true);
  if (shares.ok) {
    assert.equal(shares.shares.find((s) => s.userId === 'u-1')?.owedCents, 6000);
    assert.equal(shares.shares.find((s) => s.userId === 'u-2')?.owedCents, 3000);
  }

  const adj = computeSplitShares({
    costCents: 5000,
    payers: [{ userId: 'u-1', paidCents: 5000 }],
    participants: [
      { userId: 'u-1', value: 1000 },
      { userId: 'u-2', value: 0 },
    ],
    method: 'adjustment',
  });
  assert.equal(adj.ok, true);
  if (adj.ok) {
    assert.equal(adj.shares.find((s) => s.userId === 'u-1')?.owedCents, 3000);
    assert.equal(adj.shares.find((s) => s.userId === 'u-2')?.owedCents, 2000);
  }
});

test('F02-E3 & F02-N1: multi-payer succeeds when matching; mismatched percent fails', () => {
  const multi = computeSplitShares({
    costCents: 10000,
    payers: [
      { userId: 'u-1', paidCents: 6000 },
      { userId: 'u-2', paidCents: 4000 },
    ],
    participants: [{ userId: 'u-1' }, { userId: 'u-2' }],
    method: 'equal',
  });
  assert.equal(multi.ok, true);

  const badPct = computeSplitShares({
    costCents: 1000,
    payers: [{ userId: 'u-1', paidCents: 1000 }],
    participants: [
      { userId: 'u-1', value: 40 },
      { userId: 'u-2', value: 50 },
    ],
    method: 'percent',
  });
  assert.equal(badPct.ok, false);
});

test('F05-H1: simplifyDebts minimizes transfers while preserving net balances', () => {
  // Anna (-2000), Bob (0), Charlie (+2000)
  const transfers = simplifyDebts(
    [
      { userId: 'anna', netCents: -2000 },
      { userId: 'bob', netCents: 0 },
      { userId: 'charlie', netCents: 2000 },
    ],
    'USD'
  );
  assert.equal(transfers.length, 1);
  assert.deepEqual(transfers[0], {
    fromUserId: 'anna',
    toUserId: 'charlie',
    amountCents: 2000,
    currencyCode: 'USD',
  });
});
