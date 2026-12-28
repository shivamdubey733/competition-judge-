'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AdminSidebar } from '@/components/AdminSidebar';
import { CreateCompetitionModal } from '@/components/CreateCompetitionModal';
import { StatusBadge } from '@/components/StatusBadge';
import {
  Trophy,
  Users2,
  Scale,
  CheckCircle2,
  PlusCircle,
  Activity,
  Calendar,
  ChevronRight,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [stats, setStats] = useState<any>(null);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [activeCompetitions, setActiveCompetitions] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);

  const fetchStats = async () => {
    try {
      setIsLoadingData(true);
      const res = await fetch('/api/dashboard/stats');
      if (res.status === 403 || res.status === 401) {
        router.push('/login');
        return;
      }
      const data = await res.json();
      setStats(data.stats);
      setRecentActivities(data.recentActivities || []);
      setActiveCompetitions(data.activeCompetitions || []);
    } catch (e) {
      console.error('Stats fetch error:', e);
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      router.push('/login');
      return;
    }
    if (user?.role === 'admin') {
      fetchStats();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  if (loading || isLoadingData) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 bg-slate-50">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Loading Admin Command Center...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row bg-slate-50">
      <AdminSidebar onCreateClick={() => setIsModalOpen(true)} />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full overflow-x-hidden">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Admin Overview
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Welcome back, {user?.full_name}. Monitor active judging rooms, registered teams, and audit events.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <PlusCircle className="w-4 h-4" />
              Create Competition
            </button>
          </div>
        </div>

        {/* Overview Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Competitions
              </span>
              <Trophy className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {stats?.totalCompetitions ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {stats?.activeCompetitions ?? 0} currently active
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active
              </span>
              <Activity className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-700">
              {stats?.activeCompetitions ?? 0}
            </div>
            <div className="text-[11px] text-emerald-600 font-medium mt-1">
              Live judging in progress
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Completed
              </span>
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-blue-700">
              {stats?.completedCompetitions ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Scores finalized & ranked
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Registered Teams
              </span>
              <Users2 className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {stats?.totalTeams ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Across all tournaments
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active Judges
              </span>
              <Scale className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {stats?.totalJudges ?? 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {stats?.submittedEvaluations ?? 0} evaluations logged
            </div>
          </div>
        </div>

        {/* Active Competitions & Recent Activities Split */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Active Competitions Table / Card List */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-blue-600" />
                <h2 className="font-extrabold text-slate-900 text-base">
                  Active Competitions Management
                </h2>
              </div>
              <Link
                href="/admin/competitions"
                className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                View All
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              {activeCompetitions.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-dashed border-slate-300 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">No competitions yet</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Create your first competition to configure criteria, add teams, and assign judges.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors"
                  >
                    Create Competition
                  </button>
                </div>
              ) : activeCompetitions.map((comp) => (
                <div
                  key={comp.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={comp.status} size="sm" />
                      <span className="text-xs font-bold text-slate-400">•</span>
                      <span className="text-xs font-mono text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {comp.event_date}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-slate-900 text-base">
                      {comp.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Venue: {comp.venue}
                    </p>

                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-600 pt-2">
                      <span className="flex items-center gap-1">
                        <Users2 className="w-3.5 h-3.5 text-blue-600" />
                        {comp.teams_count} Teams
                      </span>
                      <span className="flex items-center gap-1">
                        <Scale className="w-3.5 h-3.5 text-amber-500" />
                        {comp.judges_count} Judges
                      </span>
                      <span className="flex items-center gap-1 text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {comp.submitted_evals} Submissions
                      </span>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center gap-2 shrink-0">
                    <Link
                      href={`/admin/competitions/${comp.id}`}
                      className="px-4 py-2 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors shadow-xs w-full text-center"
                    >
                      Manage Hub
                    </Link>
                    <Link
                      href={`/results/${comp.id}`}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors w-full text-center"
                    >
                      Results
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Real-time Activity Logs */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                <h2 className="font-extrabold text-slate-900 text-base">
                  Audit Activity Feed
                </h2>
              </div>
              <Link
                href="/admin/activity"
                className="text-xs font-bold text-blue-600 hover:text-blue-700"
              >
                Full Log
              </Link>
            </div>

            <div className="space-y-3.5 flex-1 overflow-y-auto max-h-[460px] pr-1">
              {recentActivities.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No activity recorded yet.
                </div>
              ) : (
                recentActivities.map((act) => (
                  <div key={act.id} className="text-xs border-l-2 border-blue-500 pl-3 py-0.5">
                    <div className="flex items-center justify-between text-slate-400 mb-0.5">
                      <span className="font-bold text-slate-800">{act.user_name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      {act.details}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Modal for Creating Competition */}
        <CreateCompetitionModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={(newId) => {
            fetchStats();
            router.push(`/admin/competitions/${newId}`);
          }}
        />
      </main>
    </div>
  );
}
