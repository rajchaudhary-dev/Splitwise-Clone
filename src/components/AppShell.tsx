'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  LayoutDashboard,
  ListOrdered,
  Menu,
  Plus,
  Settings,
  Users,
  UserPlus,
  X,
  LogOut,
  RotateCcw,
} from 'lucide-react';
import { useStore, userDisplayName } from '@/lib/store';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';
import { ToastContainer } from './ui/EmptyState';
import { GroupModal } from './GroupModal';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, currentUser, logOut, inviteFriend, pushToast, resetDemoData } = useStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [friendModalOpen, setFriendModalOpen] = useState(false);
  const [friendEmail, setFriendEmail] = useState('');
  const [friendName, setFriendName] = useState('');
  const [friendError, setFriendError] = useState('');

  const activeGroups = state.groups.filter((g) => !g.deletedAt);
  const friends = state.users.filter((u) => u.id !== state.currentUserId);

  const handleInviteFriend = (e: React.FormEvent) => {
    e.preventDefault();
    const res = inviteFriend(friendEmail, friendName);
    if (!res.ok) {
      setFriendError(res.error);
      return;
    }
    setFriendError('');
    setFriendEmail('');
    setFriendName('');
    setFriendModalOpen(false);
    pushToast({ variant: 'success', message: `Added ${userDisplayName(res.friend)} to your friends.` });
  };

  const navLinkClass = (active: boolean) =>
    `flex items-center gap-2.5 px-3 h-9 rounded-sm text-sm transition-colors duration-fast ${
      active
        ? 'bg-surface-subtle text-accent font-semibold'
        : 'text-text hover:bg-surface-subtle/60'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 h-14 flex items-center justify-between border-b border-border">
        <Link href="/dashboard" className="font-bold text-lg tracking-tight text-text">
          SquareUp
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="md:hidden p-1.5 rounded-sm text-text-muted hover:text-text"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-3 space-y-6">
        <div className="space-y-1">
          <Link
            href="/dashboard"
            aria-current={pathname === '/dashboard' ? 'page' : undefined}
            className={navLinkClass(pathname === '/dashboard')}
            onClick={() => setMobileNavOpen(false)}
          >
            <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/activity"
            aria-current={pathname === '/activity' ? 'page' : undefined}
            className={navLinkClass(pathname === '/activity')}
            onClick={() => setMobileNavOpen(false)}
          >
            <Activity className="w-4 h-4" aria-hidden="true" />
            <span>Recent activity</span>
          </Link>
          <Link
            href="/all"
            aria-current={pathname === '/all' ? 'page' : undefined}
            className={navLinkClass(pathname === '/all')}
            onClick={() => setMobileNavOpen(false)}
          >
            <ListOrdered className="w-4 h-4" aria-hidden="true" />
            <span>All expenses</span>
          </Link>
        </div>

        <div>
          <div className="flex items-center justify-between px-3 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">Groups</span>
            <button
              type="button"
              onClick={() => setGroupModalOpen(true)}
              aria-label="Create new group"
              className="p-1 rounded-sm text-text-muted hover:text-accent hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-0.5">
            {activeGroups.length === 0 ? (
              <p className="px-3 py-1.5 text-xs text-text-muted">No groups yet</p>
            ) : (
              activeGroups.map((g) => (
                <Link
                  key={g.id}
                  href={`/groups/${g.id}`}
                  aria-current={pathname === `/groups/${g.id}` ? 'page' : undefined}
                  className={navLinkClass(pathname === `/groups/${g.id}`)}
                  onClick={() => setMobileNavOpen(false)}
                >
                  <Users className="w-4 h-4 shrink-0 text-text-muted" aria-hidden="true" />
                  <span className="truncate">{g.name}</span>
                </Link>
              ))
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between px-3 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">Friends</span>
            <button
              type="button"
              onClick={() => setFriendModalOpen(true)}
              aria-label="Add friend"
              className="p-1 rounded-sm text-text-muted hover:text-accent hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-0.5">
            {friends.map((f) => (
              <Link
                key={f.id}
                href={`/friends/${f.id}`}
                aria-current={pathname === `/friends/${f.id}` ? 'page' : undefined}
                className={navLinkClass(pathname === `/friends/${f.id}`)}
                onClick={() => setMobileNavOpen(false)}
              >
                <span className="w-5 h-5 rounded-pill bg-surface-subtle text-text text-xs font-semibold flex items-center justify-center shrink-0">
                  {f.firstName.charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{userDisplayName(f)}</span>
                {f.status === 'invited' && (
                  <span className="ml-auto text-xs text-text-muted">Invited</span>
                )}
              </Link>
            ))}
          </div>
        </div>
      </nav>

      <div className="p-3 border-t border-border space-y-1">
        <Link
          href="/account/settings"
          aria-current={pathname === '/account/settings' ? 'page' : undefined}
          className={navLinkClass(pathname === '/account/settings')}
          onClick={() => setMobileNavOpen(false)}
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
          <span className="truncate">{currentUser ? userDisplayName(currentUser) : 'Account'}</span>
        </Link>
        <div className="flex items-center gap-1 px-1 pt-1">
          <button
            type="button"
            onClick={resetDemoData}
            className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-sm text-xs text-text-muted hover:text-text hover:bg-surface-subtle"
            title="Reset demo data"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset demo</span>
          </button>
          <Link
            href="/login"
            onClick={() => logOut()}
            className="flex-1 flex items-center justify-center gap-1.5 h-8 rounded-sm text-xs text-text-muted hover:text-danger hover:bg-danger-surface"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg text-text flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden h-14 px-4 border-b border-border bg-surface flex items-center justify-between sticky top-0 z-30">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation"
          aria-expanded={mobileNavOpen}
          className="p-2 -ml-2 rounded-sm text-text hover:bg-surface-subtle"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <Link href="/dashboard" className="font-bold text-base text-text">
          SquareUp
        </Link>
        <Link
          href="/account/settings"
          aria-label="Account settings"
          className="w-8 h-8 rounded-pill bg-accent text-accent-fg text-xs font-semibold flex items-center justify-center"
        >
          {currentUser?.firstName.charAt(0).toUpperCase() ?? 'A'}
        </Link>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden bg-text/40"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-64 h-full bg-surface border-r border-border"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden md:block w-60 shrink-0 bg-surface border-r border-border sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="max-w-content mx-auto px-4 sm:px-6 py-6">{children}</div>
      </main>

      <GroupModal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} />

      <Modal
        open={friendModalOpen}
        onClose={() => setFriendModalOpen(false)}
        title="Add a friend"
        size="sm"
      >
        <form onSubmit={handleInviteFriend} className="space-y-4">
          <Input
            label="Friend's email"
            type="email"
            placeholder="friend@example.com"
            value={friendEmail}
            onChange={(e) => setFriendEmail(e.target.value)}
            error={friendError}
            required
          />
          <Input
            label="First name (optional)"
            placeholder="Jordan"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFriendModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add friend</Button>
          </div>
        </form>
      </Modal>

      <ToastContainer />
    </div>
  );
}
