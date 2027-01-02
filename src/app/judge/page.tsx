'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { JudgeSidebar } from '@/components/JudgeSidebar';
import { StatusBadge } from '@/components/StatusBadge';
import {
  Scale,
  Trophy,
  CheckCircle2,
  Clock,
  ArrowRight,
  Calendar,
  MapPin,
  Loader2,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface AssignedCompetition {
  id: number;
  name: string;
  description: string;
  event_date: string;
  venue: string;
  status: 'Upcoming' | 'Active' | 'Completed';
  is_finalized: number;
  is_results_published: number;
  total_teams: number;
  evaluated_teams: number;
  draft_teams: number;
  pending_teams: number;
  progress_percentage: number;
  total_max_marks: number;
}

export default function JudgeDashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [competitions, setCompetitions] = useState<AssignedCompetition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAssignedCompetitions = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch('/api/judge/competitions');
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to fetch assigned competitions');
      }
      const data = await res.json();
      setCompetitions(data.competitions || []);
    } catch (err: any) {
      setError(err?.message || 'Error loading competitions');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'judge')) {
      if (user?.role === 'admin') {
        router.push('/admin');
      } else {
        router.push('/login');
      }
      return;
    }

    if (user && user.role === 'judge') {
      fetchAssignedCompetitions();
    }
  }, [user, loading, router]);

  const totalAssigned = competitions.length;
  const totalTeams = competitions.reduce((sum, c) => sum + (c.total_teams || 0), 0);
  const totalEvaluated = competitions.reduce((sum, c) => sum + (c.evaluated_teams || 0), 0);
  const totalPending = Math.max(0, totalTeams - totalEvaluated);
  const overallProgress = totalTeams > 0 ? Math.round((totalEvaluated / totalTeams) * 100) : 0;

  if (loading || (!user && isLoading)) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-900 text-white">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100vh-4rem)] bg-slate-50">
      <JudgeSidebar />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600/10 text-blue-600 rounded-xl">
                <Scale className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Judge Evaluation Portal</h1>
                <p className="text-sm text-slate-500">
                  Welcome, <strong className="text-slate-800">{user?.full_name}</strong>
                  {user?.organization && <span> • {user.organization}</span>}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchAssignedCompetitions}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold shadow-xs"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 mb-6 rounded-xl border bg-rose-50 border-rose-200 text-rose-800 flex items-center gap-3 text-sm">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Assigned Events</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-slate-900">{totalAssigned}</span>
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                Active
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Teams To Evaluate</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-slate-900">{totalTeams}</span>
              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                Total
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Submitted Marks</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-emerald-600">{totalEvaluated}</span>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                Locked
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Pending Evaluations</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-amber-600">{totalPending}</span>
              <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                Incomplete
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Overall Progress</p>
            <div className="space-y-1.5 mt-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-900">{overallProgress}%</span>
                <span className="text-slate-400">{totalEvaluated}/{totalTeams} Teams</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Assigned Competitions Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Your Assigned Competitions</h2>
            <span className="text-xs font-semibold text-slate-500">
              Only evaluations assigned specifically to you appear here
            </span>
          </div>

          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-600">Loading your evaluation assignments...</p>
            </div>
          ) : competitions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
              <Scale className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-800">No Competitions Assigned Yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                You have not been assigned to any live competitions yet. Please contact the competition administrator to be added as an official judge.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {competitions.map((comp) => {
                const isFullyEvaluated = comp.total_teams > 0 && comp.evaluated_teams === comp.total_teams;

                return (
                  <div
                    key={comp.id}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
                  >
                    <div className="p-6">
                      {/* Top Badges */}
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <StatusBadge status={comp.status} />
                        {comp.status === 'Upcoming' ? (
                          <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> Opens When Active
                          </span>
                        ) : comp.status === 'Completed' ? (
                          <span className="text-xs bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded-full font-bold">
                            Completed • Closed
                          </span>
                        ) : comp.is_finalized ? (
                          <span className="text-xs bg-slate-900 text-white px-2.5 py-0.5 rounded-full font-bold">
                            Competition Finalized
                          </span>
                        ) : isFullyEvaluated ? (
                          <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> All Teams Evaluated
                          </span>
                        ) : (
                          <span className="text-xs bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> In Progress ({comp.pending_teams} Pending)
                          </span>
                        )}
                      </div>

                      {/* Title & Desc */}
                      <h3 className="text-lg font-bold text-slate-900 mb-2 leading-snug">
                        {comp.name}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
                        {comp.description || 'No description provided.'}
                      </p>

                      {/* Meta Information */}
                      <div className="grid grid-cols-2 gap-2 py-3 border-y border-slate-100 text-xs text-slate-600 mb-4">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-slate-400" />
                          <span>{comp.event_date}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-slate-400" />
                          <span className="truncate">{comp.venue}</span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-600">Evaluation Progress</span>
                          <span className="text-slate-900 font-bold">
                            {comp.evaluated_teams} of {comp.total_teams} teams ({comp.progress_percentage}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isFullyEvaluated ? 'bg-emerald-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${comp.progress_percentage}%` }}
                          />
                        </div>
                        {comp.draft_teams > 0 && (
                          <p className="text-[11px] text-amber-600 font-medium">
                            • {comp.draft_teams} team evaluation(s) saved as draft
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-500 font-medium">
                        Max: <strong className="text-slate-800">{comp.total_max_marks} marks</strong>
                      </div>

                      <div className="flex items-center gap-2">
                        {comp.is_results_published ? (
                          <Link
                            href={`/public`}
                            target="_blank"
                            className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors"
                          >
                            <Trophy className="w-3.5 h-3.5" />
                            Results
                          </Link>
                        ) : null}

                        {comp.status !== 'Active' ? (
                          <Link
                            href={`/judge/competitions/${comp.id}/evaluate`}
                            className="flex items-center gap-1.5 px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-all"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {comp.status === 'Upcoming' ? 'View Only (Not Active)' : 'View Scores (Closed)'}
                            </span>
                          </Link>
                        ) : (
                          <Link
                            href={`/judge/competitions/${comp.id}/evaluate`}
                            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-[0.98] transition-all"
                          >
                            <Scale className="w-4 h-4" />
                            <span>{isFullyEvaluated ? 'View Submitted' : 'Evaluate Teams'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Security & Integrity Note */}
        <div className="mt-10 p-5 bg-blue-50/70 border border-blue-200 rounded-2xl text-xs text-blue-900 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold">Confidential & Blind Judging Assurance</h4>
            <p className="text-blue-800/80 leading-relaxed">
              Your scores are recorded with encrypted cryptographic session authentication. Evaluation marks remain strictly hidden from other judges and competing teams until the competition administrator officially publishes the combined leaderboard.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
