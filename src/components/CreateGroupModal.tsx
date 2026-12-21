'use client';

import React, { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';

export function CreateGroupModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (groupId: string) => void;
}) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a group name.');
      return;
    }
    if (trimmed.length > 100) {
      setError('Group name must be 100 characters or fewer.');
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('create_group_with_owner', {
        p_name: trimmed,
      });
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      setName('');
      onCreated(data as string);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create a group" size="sm">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Group name"
          placeholder="Goa trip, Flat 402..."
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
          error={error}
          maxLength={100}
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Create group
          </Button>
        </div>
      </form>
    </Modal>
  );
}
