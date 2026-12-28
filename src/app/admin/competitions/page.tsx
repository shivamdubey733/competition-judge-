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
  PlusCircle,
  Search,
  Calendar,
  MapPin,
  Loader2,
  Trash2,
} from 'lucide-react';

export default function CompetitionsManagementPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [competitions, setCompetitions] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const handleDeleteCompetition = async (compId: number, compName: string) => {
    if (
      !confirm(
        `Delete competition "${compName}"? This permanently removes all its teams, criteria, evaluations, and scores.`
      )
    ) {
      return;
    }
    setFeedback(null);
    setDeletingId(compId);
    try {
      const res = await fetch(`/api/competitions/${compId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete competition');
      setCompetitions((prev) => prev.filter((c) => c.id !== compId));
      setFeedback({ text: `Deleted competition "${compName}".`, type: 'success' });
    } catch (err: any) {
      setFeedback({ text: err.message || 'Failed to delete competition.', type: 'error' });
    } finally {
      setDeletingId(null);
    }
  };

  const fetchCompetitions = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const res = await fetch('/api/competitions');
      const data = await res.json();
      setCompetitions(data.competitions || []);
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      router.push('/login');
      return;
    }
    if (user?.role === 'admin') {
      fetchCompetitions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  const filteredCompetitions = competitions.filter((comp) => {
    const matchesStatus =
      statusFilter === 'ALL' || comp.status.toUpperCase() === statusFilter.toUpperCase();
    const matchesSearch =
      comp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      comp.venue.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="flex-1 flex flex-col md:flex-row bg-slate-50">
      <AdminSidebar onCreateClick={() => setIsModalOpen(true)} />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full overflow-x-hidden">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Competitions Management
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Create, configure judging parameters, assign panels, and track evaluations in real time.
            </p>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all hover:-translate-y-0.5 active:translate-y-0"
          >
            <PlusCircle className="w-4 h-4" />
            Create Competition
          </button>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs mb-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title or venue..."
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900 font-medium"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            {['ALL', 'Active', 'Upcoming', 'Completed'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mb-4 p-3 rounded-xl text-xs font-semibold flex items-center justify-between border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="font-bold opacity-70 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        {/* Competitions Table / Card List */}
        {isLoading ? (
          <div className="text-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500 font-semibold">Loading competitions...</p>
          </div>
        ) : filteredCompetitions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <Trophy className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="font-extrabold text-slate-800 text-base">No competitions found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              No tournaments match your current search or filter. Create your first competition to get started.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-500 transition-colors shadow-xs"
            >
              Create New Competition
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCompetitions.map((comp) => (
              <div
                key={comp.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <StatusBadge status={comp.status} size="sm" />
                    <span className="text-[11px] font-mono font-semibold text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {comp.event_date}
                    </span>
                  </div>

                  <h3 className="font-extrabold text-slate-900 text-base line-clamp-1 mb-1">
                    {comp.name}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
                    {comp.description || 'No description provided.'}
                  </p>

                  <div className="flex items-center gap-2 text-xs text-slate-600 mb-4 font-medium flex-wrap">
                    <span className="flex items-center gap-1 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{comp.venue}</span>
                    </span>
                    {comp.owner_name && (
                      <span className="ml-auto text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                        by {comp.owner_name}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-100 text-center mb-4 bg-slate-50/60 rounded-xl">
                    <div>
                      <span className="text-base font-black text-slate-900 block">
                        {comp.team_count}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold uppercase">Teams</span>
                    </div>
                    <div>
                      <span className="text-base font-black text-slate-900 block">
                        {comp.judge_count}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold uppercase">Judges</span>
                    </div>
                    <div>
                      <span className="text-base font-black text-slate-900 block">
                        {comp.total_max_marks || 100}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold uppercase">Total Pts</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <Link
                    href={`/results/${comp.id}`}
                    className="flex-1 text-center py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors"
                  >
                    Leaderboard
                  </Link>

                  <Link
                    href={`/admin/competitions/${comp.id}`}
                    className="flex-1 text-center py-2 px-3 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                  >
                    Manage Hub
                  </Link>

                  <button
                    type="button"
                    disabled={deletingId === comp.id}
                    onClick={() => handleDeleteCompetition(comp.id, comp.name)}
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors disabled:opacity-50"
                    title="Delete Competition"
                    aria-label={`Delete ${comp.name}`}
                  >
                    {deletingId === comp.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <CreateCompetitionModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={(newId) => {
            fetchCompetitions(true);
            router.push(`/admin/competitions/${newId}`);
          }}
        />
      </main>
    </div>
  );
}
