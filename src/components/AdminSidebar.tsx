'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Trophy,
  Users2,
  History,
  ExternalLink,
  PlusCircle,
  HelpCircle,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface AdminSidebarProps {
  onCreateClick?: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({ onCreateClick }) => {
  const pathname = usePathname();
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user && (user.id === 1 || user.is_super_admin));

  const navItems = [
    {
      label: 'Dashboard Overview',
      shortLabel: 'Overview',
      href: '/admin',
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: 'Competitions',
      shortLabel: 'Events',
      href: '/admin/competitions',
      icon: Trophy,
      exact: false,
    },
    {
      label: 'Manage Judges',
      shortLabel: 'Judges',
      href: '/admin/judges',
      icon: Users2,
      exact: false,
    },
    ...(isSuperAdmin
      ? [
          {
            label: 'Manage Admins',
            shortLabel: 'Admins',
            href: '/admin/admins',
            icon: ShieldCheck,
            exact: false,
          },
        ]
      : []),
    {
      label: 'Activity Logs',
      shortLabel: 'Logs',
      href: '/admin/activity',
      icon: History,
      exact: false,
    },
    {
      label: 'Account Settings',
      shortLabel: 'Settings',
      href: '/admin/settings',
      icon: Settings,
      exact: false,
    },
  ];

  return (
    <>
      {/* Mobile Compact Horizontal Nav Strip */}
      <div className="md:hidden sticky top-14 z-30 bg-slate-900 text-slate-300 border-b border-slate-800 px-3 py-2.5 w-full overflow-x-auto print:hidden">
        <div className="flex items-center gap-2 min-w-max">
          {navItems.map((item) => {
            const isActive = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.shortLabel}
              </Link>
            );
          })}

          <Link
            href="/public"
            target="_blank"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-slate-800/60 text-slate-300 hover:text-white"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Public
          </Link>

          {onCreateClick && (
            <button
              onClick={onCreateClick}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New
            </button>
          )}
        </div>
      </div>

      {/* Desktop Full Sidebar (pinned below top navbar while middle content scrolls) */}
      <aside className="hidden md:flex md:sticky md:top-16 md:h-[calc(100vh-4rem)] md:overflow-y-auto w-64 bg-slate-900 text-slate-300 flex-col justify-between p-4 shrink-0 shadow-xl border-r border-slate-800 print:hidden">
        <div className="space-y-6">
          {onCreateClick && (
            <button
              onClick={onCreateClick}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-sm shadow-md transition-all hover:shadow-blue-500/25 active:scale-[0.98]"
            >
              <PlusCircle className="w-4 h-4" />
              New Competition
            </button>
          )}

          <div className="space-y-1">
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Administration
            </p>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-blue-600/20 text-white font-semibold border-l-4 border-blue-500 pl-2.5'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        isActive ? 'text-blue-400' : 'text-slate-400'
                      }`}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-1 pt-4 border-t border-slate-800/80">
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Public & Guest Access
            </p>
            <Link
              href="/public"
              target="_blank"
              className="flex items-center justify-between px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors"
            >
              <span className="flex items-center gap-3">
                <ExternalLink className="w-4 h-4 text-slate-400" />
                Public Results Page
              </span>
              <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                Live
              </span>
            </Link>
          </div>
        </div>

        <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50 text-xs text-slate-400">
          <div className="flex items-center gap-2 mb-1 text-slate-200 font-semibold">
            <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
            <span>{isSuperAdmin ? 'Super Admin Access' : 'Event Admin Scope'}</span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {isSuperAdmin
              ? 'You can manage Event Admins and oversee all competitions across the platform.'
              : 'Your workspace is isolated — you only see and manage competitions and judges you create.'}
          </p>
        </div>
      </aside>
    </>
  );
};
