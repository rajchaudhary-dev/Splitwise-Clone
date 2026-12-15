'use client';

import React from 'react';
import { formatCents } from '@/lib/ledger';

export function BalanceSummaryCard({
  netByCurrency,
  totalYouOweByCurrency,
  totalOwedByCurrency,
  defaultCurrency = 'USD',
  loading = false,
}: {
  netByCurrency: Record<string, number>;
  totalYouOweByCurrency: Record<string, number>;
  totalOwedByCurrency: Record<string, number>;
  defaultCurrency?: string;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-22 rounded-md bg-surface border border-border animate-pulse p-4" />
        ))}
      </div>
    );
  }

  const currencies = Array.from(
    new Set([
      ...Object.keys(netByCurrency),
      ...Object.keys(totalYouOweByCurrency),
      ...Object.keys(totalOwedByCurrency),
    ])
  );
  const activeCurrencies = currencies.length > 0 ? currencies : [defaultCurrency];

  const renderLines = (map: Record<string, number>, tone: 'net' | 'owe' | 'owed') =>
    activeCurrencies.map((cur) => {
      const val = map[cur] ?? 0;
      const colorClass =
        val === 0
          ? 'text-text-muted'
          : tone === 'owe'
          ? 'text-danger'
          : tone === 'owed'
          ? 'text-success'
          : val > 0
          ? 'text-success'
          : 'text-danger';
      const prefix = tone === 'net' && val > 0 ? '+' : '';
      return (
        <dd key={cur} className={`font-mono text-lg font-bold tabular-nums ${colorClass}`}>
          {prefix}
          {formatCents(val, cur)}
        </dd>
      );
    });

  return (
    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-md bg-surface border border-border shadow-card p-4">
        <dt className="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">Total balance</dt>
        {renderLines(netByCurrency, 'net')}
      </div>
      <div className="rounded-md bg-surface border border-border shadow-card p-4">
        <dt className="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">You owe</dt>
        {renderLines(totalYouOweByCurrency, 'owe')}
      </div>
      <div className="rounded-md bg-surface border border-border shadow-card p-4">
        <dt className="text-xs font-medium text-text-muted uppercase tracking-wide mb-1">You are owed</dt>
        {renderLines(totalOwedByCurrency, 'owed')}
      </div>
    </dl>
  );
}
