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
} from 'lucide-react';

interface AdminSidebarProps {
  onCreateClick?: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({ onCreateClick }) => {
  const pathname = usePathname();

  const navItems = [
    {
      label: 'Dashboard Overview',
      href: '/admin',
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: 'Competitions',
      href: '/admin/competitions',
      icon: Trophy,
      exact: false,
    },
    {
      label: 'Manage Judges',
      href: '/admin/judges',
      icon: Users2,
      exact: false,
    },
    {
      label: 'Activity Logs',
      href: '/admin/activity',
      icon: History,
      exact: false,
    },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 min-h-[calc(100vh-4rem)] flex flex-col justify-between p-4 shrink-0 shadow-xl border-r border-slate-800">
      <div className="space-y-6">
        {/* Quick Action Button */}
        {onCreateClick && (
          <button
            onClick={onCreateClick}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-sm shadow-md transition-all hover:shadow-blue-500/25 active:scale-[0.98]"
          >
            <PlusCircle className="w-4 h-4" />
            New Competition
          </button>
        )}

        {/* Section Title */}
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

        {/* Quick Links */}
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

      {/* Footer Info Box */}
      <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/50 text-xs text-slate-400">
        <div className="flex items-center gap-2 mb-1 text-slate-200 font-semibold">
          <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
          <span>Role-Based Control</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          Independent judges cannot view peer marks. Automatic score calculation & tie handling enabled.
        </p>
      </div>
    </aside>
  );
};
