'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Trophy, ShieldCheck, Scale, LogOut, ExternalLink, Menu, X } from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 print:hidden">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
          {/* Logo & Platform Name */}
          <Link href="/" onClick={closeMenu} className="flex items-center gap-2 sm:gap-2.5 group min-w-0 shrink">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-sm group-hover:bg-blue-600 transition-colors shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-slate-900 text-base sm:text-lg tracking-tight block leading-none truncate">
                COMPETITION<span className="text-blue-600">JUDGE</span>
              </span>
              <span className="text-[9px] sm:text-[10px] text-slate-600 font-bold uppercase tracking-wider block mt-0.5 truncate">
                Smart Evaluation System
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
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

          {/* Right side: Desktop Profile / Mobile Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <>
                <div className="hidden sm:block text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-xs font-bold text-slate-800 truncate max-w-[140px]">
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
                  <span className="text-[11px] text-slate-600 block truncate max-w-[160px]">
                    {user.organization || user.email}
                  </span>
                </div>

                {/* Compact role badge on mobile */}
                <span
                  className={`sm:hidden text-[10px] font-extrabold px-2 py-1 rounded-md uppercase tracking-wider ${
                    user.role === 'admin'
                      ? 'bg-slate-900 text-white'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {user.role}
                </span>

                <button
                  onClick={() => logout()}
                  className="hidden md:inline-flex p-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-blue-600 rounded-lg shadow-sm transition-colors"
              >
                Sign In
              </Link>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white shadow-lg">
          <div className="px-3 py-3 space-y-1.5">
            {user && (
              <div className="px-3 py-2.5 mb-2 bg-slate-50 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    {user.full_name}
                  </span>
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                      user.role === 'admin'
                        ? 'bg-slate-900 text-white'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {user.role}
                  </span>
                </div>
                <span className="text-xs text-slate-500 block truncate mt-0.5">
                  {user.organization || user.email}
                </span>
              </div>
            )}

            {user?.role === 'admin' && (
              <Link
                href="/admin"
                onClick={closeMenu}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Admin Dashboard
              </Link>
            )}

            {user?.role === 'judge' && (
              <Link
                href="/judge"
                onClick={closeMenu}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Scale className="w-4 h-4 text-blue-600" />
                Judge Portal
              </Link>
            )}

            <Link
              href="/public"
              onClick={closeMenu}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              <ExternalLink className="w-4 h-4 text-slate-500" />
              Public Results
            </Link>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  logout();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 text-left mt-1 border-t border-slate-100 pt-3"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            ) : (
              <Link
                href="/login"
                onClick={closeMenu}
                className="flex items-center justify-center px-3 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-blue-600 mt-2"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
