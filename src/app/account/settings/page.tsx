'use client';

import React, { useEffect, useState } from 'react';
import { SUPPORTED_CURRENCIES } from '@/lib/ledger';
import { useStore } from '@/lib/store';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function AccountSettingsPage() {
  const { currentUser, updateAccount, pushToast } = useStore();
  const [firstName, setFirstName] = useState(currentUser?.firstName ?? '');
  const [lastName, setLastName] = useState(currentUser?.lastName ?? '');
  const [defaultCurrency, setDefaultCurrency] = useState(currentUser?.defaultCurrency ?? 'USD');
  const [expenseAdded, setExpenseAdded] = useState(
    currentUser?.emailNotifications.expenseAdded ?? true
  );
  const [expenseEdited, setExpenseEdited] = useState(
    currentUser?.emailNotifications.expenseEdited ?? true
  );
  const [commentAdded, setCommentAdded] = useState(
    currentUser?.emailNotifications.commentAdded ?? true
  );
  const [weeklySummary, setWeeklySummary] = useState(
    currentUser?.emailNotifications.weeklySummary ?? false
  );

  useEffect(() => {
    if (!currentUser) return;
    setFirstName(currentUser.firstName);
    setLastName(currentUser.lastName);
    setDefaultCurrency(currentUser.defaultCurrency);
    setExpenseAdded(currentUser.emailNotifications.expenseAdded);
    setExpenseEdited(currentUser.emailNotifications.expenseEdited);
    setCommentAdded(currentUser.emailNotifications.commentAdded);
    setWeeklySummary(currentUser.emailNotifications.weeklySummary);
  }, [currentUser]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateAccount({
      firstName: firstName.trim() || 'User',
      lastName: lastName.trim(),
      defaultCurrency,
      emailNotifications: {
        expenseAdded,
        expenseEdited,
        commentAdded,
        weeklySummary,
      },
    });
    pushToast({ variant: 'success', message: 'Account settings saved.' });
  };

  return (
    <AppShell>
      <div className="max-w-xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-text">Account settings</h1>
          <p className="text-sm text-text-muted">Manage your profile, currency, and notification preferences.</p>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <section className="p-5 rounded-md border border-border bg-bg space-y-4">
            <h2 className="text-base font-semibold text-text">Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="First name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
              <Input
                label="Last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <Input
              label="Email"
              type="email"
              value={currentUser?.email ?? ''}
              disabled
              hint="Primary login email."
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="acc-currency" className="text-sm font-medium text-text">
                Default currency
              </label>
              <select
                id="acc-currency"
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="h-10 px-3 bg-bg border border-border-input rounded-sm text-sm text-text"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="p-5 rounded-md border border-border bg-bg space-y-3">
            <h2 className="text-base font-semibold text-text">Email notifications</h2>
            {[
              { label: 'When an expense is added', checked: expenseAdded, set: setExpenseAdded },
              { label: 'When an expense is edited or deleted', checked: expenseEdited, set: setExpenseEdited },
              { label: 'When someone comments on an expense', checked: commentAdded, set: setCommentAdded },
              { label: 'Weekly balance summary digest', checked: weeklySummary, set: setWeeklySummary },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-2.5 cursor-pointer text-sm text-text">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="h-4 w-4 rounded-sm border-border-input text-accent"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </section>

          <div className="flex justify-end">
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
