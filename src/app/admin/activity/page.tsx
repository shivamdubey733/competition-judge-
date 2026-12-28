'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AdminSidebar } from '@/components/AdminSidebar';
import {
  History,
  Search,
  RefreshCw,
  Loader2,
  User,
  Trophy,
  CheckCircle2,
  Lock,
  Unlock,
} from 'lucide-react';

interface ActivityLog {
  id: number;
  user_id: number | null;
  user_name: string;
  action: string;
  details: string;
  competition_id: number | null;
  competition_name: string | null;
  created_at: string;
}

export default function ActivityLogsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [competitions, setCompetitions] = useState<any[]>([]);
  const [selectedCompId, setSelectedCompId] = useState<string>('all');
  const [selectedAction, setSelectedAction] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchLogs = async () => {
    try {
      setIsLoading(true);
      const url = selectedCompId !== 'all' 
        ? `/api/activity?competition_id=${selectedCompId}&limit=200`
        : '/api/activity?limit=200';

      const [resLogs, resComps] = await Promise.all([
        fetch(url),
        fetch('/api/competitions'),
      ]);

      if (resLogs.ok) {
        const data = await resLogs.json();
        setLogs(data.logs || []);
      }
      if (resComps.ok) {
        const data = await resComps.json();
        setCompetitions(data.competitions || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      router.push('/login');
      return;
    }
    if (user && user.role === 'admin') {
      fetchLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, router, selectedCompId]);

  const filteredLogs = logs.filter((log) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      log.user_name.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q) ||
      (log.competition_name && log.competition_name.toLowerCase().includes(q));

    const matchesAction =
      selectedAction === 'all' || log.action.toUpperCase().includes(selectedAction.toUpperCase());

    return matchesSearch && matchesAction;
  });

  const getActionBadge = (action: string) => {
    const act = action.toUpperCase();
    if (act.includes('SUBMITTED')) {
      return {
        label: 'Evaluation Submitted',
        bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: CheckCircle2,
      };
    }
    if (act.includes('REOPENED')) {
      return {
        label: 'Evaluation Reopened',
        bg: 'bg-amber-50 text-amber-700 border-amber-200',
        icon: Unlock,
      };
    }
    if (act.includes('COMPETITION_CREATED') || act.includes('STATUS_CHANGE')) {
      return {
        label: 'Competition Lifecycle',
        bg: 'bg-blue-50 text-blue-700 border-blue-200',
        icon: Trophy,
      };
    }
    if (act.includes('JUDGE')) {
      return {
        label: 'Judge Account',
        bg: 'bg-purple-50 text-purple-700 border-purple-200',
        icon: User,
      };
    }
    if (act.includes('FINALIZED')) {
      return {
        label: 'Results Finalized',
        bg: 'bg-slate-900 text-white border-slate-900',
        icon: Lock,
      };
    }
    return {
      label: action.replace(/_/g, ' '),
      bg: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: History,
    };
  };

  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return isoStr;
    }
  };

  if (loading || (!user && isLoading)) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-900 text-white">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100vh-4rem)] bg-slate-50">
      <AdminSidebar />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600/10 text-blue-600 rounded-xl">
                <History className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Audit Trail & Activity Logs</h1>
                <p className="text-sm text-slate-500">
                  Comprehensive audit log of evaluations, criteria configurations, score submissions, and admin events
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchLogs}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold shadow-xs"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by user, action, or details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 focus:outline-hidden"
            />
          </div>

          {/* Filter by Competition */}
          <div>
            <select
              value={selectedCompId}
              onChange={(e) => setSelectedCompId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
            >
              <option value="all">All Competitions</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Filter by Action Category */}
          <div>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
            >
              <option value="all">All Event Types</option>
              <option value="EVALUATION">Evaluations (Submit / Draft / Reopen)</option>
              <option value="COMPETITION">Competition Events</option>
              <option value="JUDGE">Judge Accounts</option>
              <option value="CRITERIA">Judging Criteria</option>
            </select>
          </div>
        </div>

        {/* Logs Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recorded Audit Events
            </span>
            <span className="text-xs font-semibold text-slate-500">
              Showing {filteredLogs.length} events
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-100/70 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">Timestamp</th>
                  <th className="py-3.5 px-4">Action</th>
                  <th className="py-3.5 px-4">Triggered By</th>
                  <th className="py-3.5 px-4">Competition</th>
                  <th className="py-3.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto mb-2" />
                      <p className="text-xs text-slate-500">Loading audit trail...</p>
                    </td>
                  </tr>
                ) : filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-slate-500">
                      <History className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-slate-700">No activity logs recorded</p>
                      <p className="text-xs text-slate-400 mt-1">Actions taken by admins and judges will automatically appear here.</p>
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const badge = getActionBadge(log.action);
                    const Icon = badge.icon;

                    return (
                      <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-500 whitespace-nowrap">
                          {formatDate(log.created_at)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border ${badge.bg}`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{badge.label}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 text-xs">
                            {log.user_name}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {log.competition_name ? (
                            <span className="text-xs font-medium text-blue-700 bg-blue-50/80 px-2 py-0.5 rounded">
                              {log.competition_name}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 max-w-md">
                          {log.details}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
