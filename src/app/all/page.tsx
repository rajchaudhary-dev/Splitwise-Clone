'use client';

import React, { useState } from 'react';
import { Download, Plus, Receipt, Search } from 'lucide-react';
import { useStore } from '@/lib/store';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExpenseModal } from '@/components/ExpenseModal';
import { ExpenseRow } from '@/components/ExpenseRow';

export default function AllExpensesPage() {
  const { state, hydrated, pushToast } = useStore();
  const [query, setQuery] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);

  const visibleExpenses = state.expenses
    .filter((e) => !e.deletedAt)
    .filter((e) =>
      query.trim()
        ? e.description.toLowerCase().includes(query.trim().toLowerCase()) ||
          e.notes.toLowerCase().includes(query.trim().toLowerCase())
        : true
    )
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

  const handleExportCsv = () => {
    const header = 'date,description,amount,currency,split_method,is_payment\n';
    const rows = visibleExpenses
      .map(
        (e) =>
          `${e.expenseDate},"${e.description.replace(/"/g, '""')}",${(e.costCents / 100).toFixed(2)},${e.currencyCode},${e.splitMethod},${e.isPayment}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `squareup-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ variant: 'success', message: `Exported ${visibleExpenses.length} expenses to CSV.` });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-text">All expenses</h1>
            <p className="text-sm text-text-muted">Search and review every expense across your account.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={handleExportCsv} disabled={visibleExpenses.length === 0}>
              <Download className="w-4 h-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button variant="primary" onClick={() => setExpenseOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add an expense
            </Button>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search
            className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Search expenses by description or note..."
            aria-label="Search expenses"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full h-10 pl-9 pr-3 bg-bg border border-border-input rounded-sm text-sm text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>

        <div className="border border-border rounded-md bg-bg overflow-hidden">
          {!hydrated ? (
            <div className="p-6 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 bg-surface rounded-sm animate-pulse" />
              ))}
            </div>
          ) : visibleExpenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-6 h-6" aria-hidden="true" />}
              title={query ? 'No matching expenses' : 'No expenses yet'}
              description={
                query
                  ? `No expenses matched "${query}".`
                  : 'Add your first shared expense to see it listed here.'
              }
              action={
                query ? (
                  <Button variant="secondary" onClick={() => setQuery('')}>
                    Clear search
                  </Button>
                ) : (
                  <Button onClick={() => setExpenseOpen(true)}>Add an expense</Button>
                )
              }
            />
          ) : (
            <div>
              {visibleExpenses.map((exp) => (
                <ExpenseRow key={exp.id} expense={exp} />
              ))}
            </div>
          )}
        </div>
      </div>

      <ExpenseModal open={expenseOpen} onClose={() => setExpenseOpen(false)} />
    </AppShell>
  );
}
