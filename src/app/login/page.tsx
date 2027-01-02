'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { BrandLoader } from '@/components/BrandLoader';
import {
  Trophy,
  ShieldCheck,
  Scale,
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  MailCheck,
  RefreshCw,
} from 'lucide-react';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState<'admin' | 'judge'>('admin');
  const [isLoading, setIsLoading] = useState(false);
  const [signingInMessage, setSigningInMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Admin 2FA OTP state
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string>('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const { login, verifyOtp } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleTabChange = (tab: 'admin' | 'judge') => {
    setActiveTab(tab);
    setError(null);
    setInfoMessage(null);
    setIdentifier('');
    setPassword('');
    setChallengeId(null);
    setOtpCode('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setIsLoading(true);

    try {
      const result = await login(identifier, password);
      if (!result.success) {
        setError(result.error || 'Authentication failed. Please check your credentials.');
        return;
      }

      if (result.requiresOtp && result.challengeId) {
        setChallengeId(result.challengeId);
        setMaskedEmail(result.maskedEmail || 'your admin email');
        setOtpCode('');
        setResendCooldown(30);
        setInfoMessage(`We sent a 6-digit login code to ${result.maskedEmail || 'your email'}.`);
        return;
      }

      setSigningInMessage(
        result.user?.role === 'admin'
          ? 'Opening Admin Dashboard...'
          : 'Opening Judge Portal...'
      );
      if (result.user?.role === 'admin') {
        router.push('/admin');
      } else {
        router.push('/judge');
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected login error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setError(null);
    setInfoMessage(null);
    setIsLoading(true);

    try {
      const result = await verifyOtp(challengeId, otpCode);
      if (!result.success) {
        setError(result.error || 'Invalid verification code.');
        return;
      }
      setSigningInMessage('Verification successful! Opening Admin Dashboard...');
      router.push('/admin');
    } catch (err: any) {
      setError(err.message || 'Failed to verify code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!challengeId || resendCooldown > 0) return;
    setError(null);
    setInfoMessage(null);
    setIsResending(true);

    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to resend code.');
        return;
      }
      setInfoMessage(data.message || 'A fresh 6-digit code was sent.');
      setOtpCode('');
      setResendCooldown(30);
    } catch (err: any) {
      setError(err.message || 'Network error while resending code.');
    } finally {
      setIsResending(false);
    }
  };

  if (signingInMessage) {
    return <BrandLoader message={signingInMessage} />;
  }

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-slate-50">
      <div className="max-w-md w-full">
        {/* Logo Card */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            {challengeId ? (
              <MailCheck className="w-6 h-6 text-blue-400" />
            ) : (
              <Trophy className="w-6 h-6 text-amber-400" />
            )}
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            {challengeId ? 'Enter Verification Code' : 'Sign In to Competition Judge'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {challengeId
              ? `2-Step Verification sent to ${maskedEmail}`
              : 'Choose your role and enter authorized credentials'}
          </p>
        </div>

        {/* Login / OTP Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden p-6 sm:p-8">
          {!challengeId ? (
            <>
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
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter your username or email"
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
                      autoComplete="current-password"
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
                      {activeTab === 'admin' ? 'Continue to Verification' : 'Sign In as Judge'}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-6 pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
                {activeTab === 'admin'
                  ? 'Admin accounts are protected with a 6-digit email verification code.'
                  : 'Accounts are provisioned securely by your competition administrator.'}
              </p>
            </>
          ) : (
            <>
              {infoMessage && (
                <div className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-xl flex items-start gap-2 font-medium">
                  <MailCheck className="w-4 h-4 shrink-0 text-blue-600 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              {error && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 text-center">
                    6-Digit Login Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    autoFocus
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full py-3.5 text-center font-mono text-2xl font-black tracking-[0.5em] bg-slate-50 border-2 border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:border-blue-600 text-slate-900"
                  />
                  <p className="text-[11px] text-slate-400 text-center mt-2">
                    Expires in 10 minutes • Check Spam/Junk if not in Inbox
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || otpCode.length !== 6}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <>
                      Verify & Sign In
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setChallengeId(null);
                    setOtpCode('');
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 font-semibold flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Login
                </button>

                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || isResending}
                  className="text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 disabled:text-slate-400"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
