'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  Trophy,
  ShieldCheck,
  Scale,
  Lock,
  User,
  ArrowRight,
  Loader2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [activeTab, setActiveTab] = useState<'admin' | 'judge'>('admin');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { login } = useAuth();
  const router = useRouter();

  const handleTabChange = (tab: 'admin' | 'judge') => {
    setActiveTab(tab);
    setError(null);
    if (tab === 'admin') {
      setIdentifier('admin');
      setPassword('admin123');
    } else {
      setIdentifier('judge_sarah');
      setPassword('judge123');
    }
  };

  const handleQuickFill = (userIdent: string, pass: string, tab: 'admin' | 'judge') => {
    setActiveTab(tab);
    setIdentifier(userIdent);
    setPassword(pass);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await login(identifier, password);
      if (result.success) {
        if (activeTab === 'admin' || identifier.toLowerCase().includes('admin')) {
          router.push('/admin');
        } else {
          router.push('/judge');
        }
      } else {
        setError(result.error || 'Authentication failed. Please check credentials.');
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected login error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-slate-50">
      <div className="max-w-md w-full">
        {/* Logo Card */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            <Trophy className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            Sign In to Competition Judge
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Choose your role and enter authorized credentials
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden p-6 sm:p-8">
          {/* Role Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl mb-6 border border-slate-200">
            <button
              type="button"
              onClick={() => handleTabChange('admin')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-2 transition-all ${
                activeTab === 'admin'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              Admin Login
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('judge')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-2 transition-all ${
                activeTab === 'judge'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-4 h-4 text-blue-400" />
              Judge Login
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Username or Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={activeTab === 'admin' ? 'admin' : 'judge_sarah'}
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-medium text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-medium text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              ) : (
                <>
                  Sign In as {activeTab === 'admin' ? 'Admin' : 'Judge'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Accounts Selection */}
          <div className="mt-6 pt-5 border-t border-slate-200">
            <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>One-Click Test Accounts</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleQuickFill('admin', 'admin123', 'admin')}
                className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left transition-colors"
              >
                <span className="font-bold text-slate-800 block text-xs">Chief Admin</span>
                <span className="text-[10px] text-slate-500 font-mono">admin / admin123</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('judge_sarah', 'judge123', 'judge')}
                className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left transition-colors"
              >
                <span className="font-bold text-slate-800 block text-xs">Dr. Sarah (Judge)</span>
                <span className="text-[10px] text-slate-500 font-mono">judge_sarah</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('judge_michael', 'judge123', 'judge')}
                className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left transition-colors"
              >
                <span className="font-bold text-slate-800 block text-xs">Prof. Michael</span>
                <span className="text-[10px] text-slate-500 font-mono">judge_michael</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('judge_priya', 'judge123', 'judge')}
                className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left transition-colors"
              >
                <span className="font-bold text-slate-800 block text-xs">Dr. Priya (Judge)</span>
                <span className="text-[10px] text-slate-500 font-mono">judge_priya</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
