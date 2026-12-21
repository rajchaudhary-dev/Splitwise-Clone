'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, LayoutDashboard, LogOut, Plus, Settings, Users } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { BrandMark } from './BrandMark';
import { CreateGroupModal } from './CreateGroupModal';

export interface NavGroup {
  id: string;
  name: string;
}

export function AppShell({
  children,
  groups: propGroups,
  onGroupCreated,
}: {
  children: React.ReactNode;
  groups?: NavGroup[];
  onGroupCreated?: (groupId: string) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [groups, setGroups] = useState<NavGroup[]>(propGroups ?? []);
  const [groupModalOpen, setGroupModalOpen] = useState(false);

  const isGroupDetail = pathname.startsWith('/groups/');

  useEffect(() => {
    if (propGroups) {
      setGroups(propGroups);
      return;
    }
    let active = true;
    async function loadGroups() {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data } = await supabase
        .from('groups')
        .select('id, name')
        .is('archived_at', null)
        .order('created_at', { ascending: false });
      if (active && data) setGroups(data);
    }
    loadGroups();
    return () => {
      active = false;
    };
  }, [propGroups]);

  const handleLogOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const navLinkClass = (active: boolean) =>
    `flex items-center gap-2.5 px-3 h-10 rounded-[6px] text-[14px] transition-colors whitespace-nowrap ${
      active
        ? 'bg-surface-subtle text-accent font-semibold'
        : 'text-text-muted hover:text-text hover:bg-surface-subtle/60'
    }`;

  const mobileTabClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[52px] py-1.5 text-[12px] transition-colors ${
      active ? 'text-accent font-semibold' : 'text-text-muted hover:text-text'
    }`;

  return (
    <div className="min-h-screen bg-bg text-text flex flex-col md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-accent focus:text-accent-fg focus:rounded-[6px] focus:text-[14px] focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Mobile Top Header (< 768px) */}
      <header className="md:hidden h-14 px-4 border-b border-border bg-bg flex items-center justify-between sticky top-0 z-30">
        <BrandMark href="/dashboard" />
        {!isGroupDetail && (
          <button
            type="button"
            onClick={() => setGroupModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-[6px] bg-accent text-accent-fg text-[14px] font-semibold hover:bg-accent-hover whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            New group
          </button>
        )}
      </header>

      {/* Desktop/Tablet Sidebar (>= 768px) */}
      <aside className="hidden md:flex md:flex-col w-sidebar shrink-0 bg-bg border-r border-border sticky top-0 h-screen">
        <div className="px-4 h-14 flex items-center border-b border-border">
          <BrandMark href="/dashboard" />
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-3 space-y-6">
          <div className="space-y-1">
            <Link
              href="/dashboard"
              aria-current={pathname === '/dashboard' ? 'page' : undefined}
              className={navLinkClass(pathname === '/dashboard')}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/activity"
              aria-current={pathname === '/activity' ? 'page' : undefined}
              className={navLinkClass(pathname === '/activity')}
            >
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Activity</span>
            </Link>
            <Link
              href="/settings"
              aria-current={pathname === '/settings' ? 'page' : undefined}
              className={navLinkClass(pathname === '/settings')}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Settings</span>
            </Link>
          </div>

          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[14px] font-semibold text-text-muted">Groups</span>
              {!isGroupDetail && (
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(true)}
                  aria-label="Create new group"
                  className="p-1.5 rounded-[6px] text-text-muted hover:text-accent hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-colors"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {groups.length === 0 ? (
                <p className="px-3 py-1.5 text-[14px] text-text-muted">No groups yet</p>
              ) : (
                groups.map((g) => (
                  <Link
                    key={g.id}
                    href={`/groups/${g.id}`}
                    aria-current={pathname === `/groups/${g.id}` ? 'page' : undefined}
                    className={navLinkClass(pathname === `/groups/${g.id}`)}
                  >
                    <Users className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
                    <span className="truncate">{g.name}</span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </nav>

        <div className="p-3 border-t border-border">
          <button
            type="button"
            onClick={handleLogOut}
            className="w-full flex items-center gap-2.5 px-3 h-10 rounded-[6px] text-[14px] text-text-muted hover:text-danger hover:bg-danger-surface transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 pb-20 md:pb-8">
        <div className="px-4 sm:px-8 py-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-bg border-t border-border flex items-stretch"
      >
        <Link
          href="/dashboard"
          aria-current={pathname === '/dashboard' ? 'page' : undefined}
          className={mobileTabClass(pathname === '/dashboard' || pathname.startsWith('/groups/'))}
        >
          <LayoutDashboard className="w-5 h-5" aria-hidden="true" />
          <span>Groups</span>
        </Link>
        <Link
          href="/activity"
          aria-current={pathname === '/activity' ? 'page' : undefined}
          className={mobileTabClass(pathname === '/activity')}
        >
          <Activity className="w-5 h-5" aria-hidden="true" />
          <span>Activity</span>
        </Link>
        <Link
          href="/settings"
          aria-current={pathname === '/settings' ? 'page' : undefined}
          className={mobileTabClass(pathname === '/settings')}
        >
          <Settings className="w-5 h-5" aria-hidden="true" />
          <span>Settings</span>
        </Link>
      </nav>

      <CreateGroupModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        onCreated={(groupId) => {
          setGroupModalOpen(false);
          if (onGroupCreated) {
            onGroupCreated(groupId);
          } else {
            router.push(`/groups/${groupId}`);
            router.refresh();
          }
        }}
      />
    </div>
  );
}
