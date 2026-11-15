'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Trophy, ShieldCheck, Scale, LogOut, ExternalLink, RefreshCw } from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout, login } = useAuth();

  const handleQuickSwitch = async (role: 'admin' | 'judge1' | 'judge2' | 'judge3') => {
    if (role === 'admin') {
      await login('admin', 'admin123');
    } else if (role === 'judge1') {
      await login('judge_sarah', 'judge123');
    } else if (role === 'judge2') {
      await login('judge_michael', 'judge123');
    } else if (role === 'judge3') {
      await login('judge_priya', 'judge123');
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Platform Name */}
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-sm group-hover:bg-blue-600 transition-colors">
                <Trophy className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <span className="font-extrabold text-slate-900 text-lg tracking-tight block leading-none">
                  COMPETITION<span className="text-blue-600">JUDGE</span>
                </span>
                <span className="text-[10px] text-slate-600 font-bold uppercase tracking-wider block mt-0.5">
                  Smart Evaluation System
                </span>
              </div>
            </Link>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center gap-1.5 text-sm font-medium text-slate-600">
            {user?.role === 'admin' && (
              <Link
                href="/admin"
                className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Admin Dashboard
              </Link>
            )}

            {user?.role === 'judge' && (
              <Link
                href="/judge"
                className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5"
              >
                <Scale className="w-4 h-4 text-blue-600" />
                Judge Portal
              </Link>
            )}

            <Link
              href="/public"
              className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4 text-slate-400" />
              Public Results
            </Link>
          </nav>

          {/* User Profile & Demo Switcher */}
          <div className="flex items-center gap-3">
            {/* Quick Demo Role Switcher for seamless testing */}
            <div className="hidden lg:flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
              <span className="px-2 text-slate-700 flex items-center gap-1">
                <RefreshCw className="w-3 h-3 text-slate-500" /> Demo:
              </span>
              <button
                onClick={() => handleQuickSwitch('admin')}
                className={`px-2 py-1 rounded text-xs transition-colors ${
                  user?.role === 'admin'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
                title="Switch to Chief Admin"
              >
                Admin
              </button>
              <button
                onClick={() => handleQuickSwitch('judge1')}
                className={`px-2 py-1 rounded text-xs transition-colors ${
                  user?.username === 'judge_sarah'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
                title="Switch to Judge Sarah"
              >
                Judge Sarah
              </button>
              <button
                onClick={() => handleQuickSwitch('judge2')}
                className={`px-2 py-1 rounded text-xs transition-colors ${
                  user?.username === 'judge_michael'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
                title="Switch to Judge Michael"
              >
                Judge Michael
              </button>
              <button
                onClick={() => handleQuickSwitch('judge3')}
                className={`px-2 py-1 rounded text-xs transition-colors ${
                  user?.username === 'judge_priya'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
                title="Switch to Judge Priya"
              >
                Judge Priya
              </button>
            </div>

            {user ? (
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-xs font-bold text-slate-800">
                      {user.full_name}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                        user.role === 'admin'
                          ? 'bg-slate-900 text-white'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {user.role}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-600 block truncate max-w-[150px]">
                    {user.organization || user.email}
                  </span>
                </div>

                <button
                  onClick={() => logout()}
                  className="p-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-blue-600 rounded-lg shadow-sm transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
