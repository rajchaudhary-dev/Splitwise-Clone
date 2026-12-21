import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { computeSplits, parseToPaise, simplifyDebts } = require('../.test-dist/ledger.js');

test('parseToPaise parses valid INR strings into integer paise', () => {
  assert.equal(parseToPaise('10.00'), 1000);
  assert.equal(parseToPaise('1,234.56'), 123456);
  assert.equal(parseToPaise('0.01'), 1);
  assert.equal(parseToPaise('0.00'), null);
  assert.equal(parseToPaise('-5.00'), null);
  assert.equal(parseToPaise('abc'), null);
});

test('equal 3-way split of ₹10.00 (1000 paise) gives deterministic remainder to lowest userId', () => {
  const res = computeSplits({
    amountPaise: 1000,
    participants: [{ userId: 'u-3' }, { userId: 'u-1' }, { userId: 'u-2' }],
    splitType: 'equal',
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const total = res.splits.reduce((a: number, s: { amountPaise: number }) => a + s.amountPaise, 0);
  assert.equal(total, 1000);
  assert.deepEqual(res.splits, [
    { userId: 'u-1', amountPaise: 334 },
    { userId: 'u-2', amountPaise: 333 },
    { userId: 'u-3', amountPaise: 333 },
  ]);
});

test('exact and percent splits sum to amountPaise and reject mismatches', () => {
  const exact = computeSplits({
    amountPaise: 5000,
    participants: [
      { userId: 'u-1', value: 1500 },
      { userId: 'u-2', value: 3500 },
    ],
    splitType: 'exact',
  });
  assert.equal(exact.ok, true);

  const badExact = computeSplits({
    amountPaise: 5000,
    participants: [
      { userId: 'u-1', value: 1500 },
      { userId: 'u-2', value: 3000 },
    ],
    splitType: 'exact',
  });
  assert.equal(badExact.ok, false);

  const pct = computeSplits({
    amountPaise: 10000,
    participants: [
      { userId: 'u-1', value: 33.33 },
      { userId: 'u-2', value: 33.33 },
      { userId: 'u-3', value: 33.34 },
    ],
    splitType: 'percent',
  });
  assert.equal(pct.ok, true);
  if (pct.ok) {
    assert.equal(
      pct.splits.reduce((a: number, s: { amountPaise: number }) => a + s.amountPaise, 0),
      10000
    );
  }

  const badPct = computeSplits({
    amountPaise: 1000,
    participants: [
      { userId: 'u-1', value: 40 },
      { userId: 'u-2', value: 50 },
    ],
    splitType: 'percent',
  });
  assert.equal(badPct.ok, false);
});

test('simplifyDebts produces at most N-1 transfers and preserves net balances', () => {
  const balances = [
    { userId: 'a', netPaise: -2500 },
    { userId: 'b', netPaise: -1500 },
    { userId: 'c', netPaise: 0 },
    { userId: 'd', netPaise: 4000 },
  ];
  const transfers = simplifyDebts(balances);
  assert.ok(transfers.length <= balances.length - 1);

  const netCheck = new Map<string, number>();
  for (const t of transfers) {
    netCheck.set(t.fromUserId, (netCheck.get(t.fromUserId) ?? 0) - t.amountPaise);
    netCheck.set(t.toUserId, (netCheck.get(t.toUserId) ?? 0) + t.amountPaise);
  }
  assert.equal(netCheck.get('a'), -2500);
  assert.equal(netCheck.get('b'), -1500);
  assert.equal(netCheck.get('c') ?? 0, 0);
  assert.equal(netCheck.get('d'), 4000);
});
