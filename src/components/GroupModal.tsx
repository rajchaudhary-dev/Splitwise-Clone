'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from '@/lib/store';
import type { GroupType } from '@/lib/types';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';

const GROUP_TYPES: { value: GroupType; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'trip', label: 'Trip' },
  { value: 'couple', label: 'Couple' },
  { value: 'other', label: 'Other' },
];

export function GroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { createGroup, pushToast } = useStore();
  const [name, setName] = useState('');
  const [groupType, setGroupType] = useState<GroupType>('trip');
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [emailsRaw, setEmailsRaw] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const memberEmails = emailsRaw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const res = createGroup({ name, groupType, simplifyDebts, memberEmails });
    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError('');
    setName('');
    setEmailsRaw('');
    onClose();
    pushToast({ variant: 'success', message: `Group "${res.group.name}" created.` });
    router.push(`/groups/${res.group.id}`);
  };

  return (
    <Modal open={open} onClose={onClose} title="Create a group" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Group name"
          placeholder="e.g., Lisbon Trip 2027"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error}
          required
        />

        <div>
          <span className="block text-sm font-medium text-text mb-1.5">Group type</span>
          <div className="grid grid-cols-4 gap-2">
            {GROUP_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setGroupType(t.value)}
                className={`h-9 rounded-sm text-sm font-medium border transition-colors ${
                  groupType === t.value
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-bg text-text border-border hover:bg-surface'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="group-members" className="text-sm font-medium text-text">
            Invite members by email (comma or newline separated)
          </label>
          <textarea
            id="group-members"
            rows={3}
            placeholder="sam@example.com, jordan@example.com"
            value={emailsRaw}
            onChange={(e) => setEmailsRaw(e.target.value)}
            className="w-full p-3 bg-bg text-text text-sm rounded-sm border border-border-input placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>

        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={simplifyDebts}
            onChange={(e) => setSimplifyDebts(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded-sm border-border-input text-accent focus:ring-accent"
          />
          <span className="text-sm text-text">
            <span className="font-medium block">Simplify group debts</span>
            <span className="text-xs text-text-muted">
              Automatically minimize the number of payments needed to settle up.
            </span>
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Create group</Button>
        </div>
      </form>
    </Modal>
  );
}
