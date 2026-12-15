'use client';

import React, { useState } from 'react';
import { Receipt } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { BalanceSummaryCard } from '@/components/ui/BalanceSummaryCard';

export default function DesignPrimitivesPage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <main className="max-w-content mx-auto p-6 space-y-10">
      <header className="border-b border-border pb-4">
        <h1 className="text-xl font-bold text-text">Design System Primitives</h1>
        <p className="text-sm text-text-muted">Isolated showcase of semantic tokens and accessible UI primitives.</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Buttons</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" loading>Loading</Button>
          <Button variant="primary" disabled>Disabled</Button>
        </div>
      </section>

      <section className="space-y-3 max-w-md">
        <h2 className="text-lg font-semibold text-text">Inputs</h2>
        <Input label="Description" placeholder="Dinner with friends" />
        <Input label="Amount" prefixText="USD" placeholder="0.00" error="Amount must be greater than 0.00" />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Balance Summary Card</h2>
        <BalanceSummaryCard
          netByCurrency={{ USD: 12550 }}
          totalYouOweByCurrency={{ USD: 4200 }}
          totalOwedByCurrency={{ USD: 16750 }}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Modal & EmptyState</h2>
        <Button onClick={() => setModalOpen(true)}>Open sample modal</Button>
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Sample modal" size="sm">
          <p className="text-sm text-text-muted mb-4">Accessible dialog with Escape key and focus ring.</p>
          <div className="flex justify-end">
            <Button onClick={() => setModalOpen(false)}>Close</Button>
          </div>
        </Modal>
        <div className="border border-border rounded-md">
          <EmptyState
            icon={<Receipt className="w-6 h-6" aria-hidden="true" />}
            title="No expenses yet"
            description="Add your first shared bill to start tracking balances."
            action={<Button>Add an expense</Button>}
          />
        </div>
      </section>
    </main>
  );
}
