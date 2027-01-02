'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AdminSidebar } from '@/components/AdminSidebar';
import { StatusBadge } from '@/components/StatusBadge';
import { QrCodeModal } from '@/components/QrCodeModal';
import { PenaltiesAndStatusTab } from '@/components/PenaltiesAndStatusTab';
import { TeamExportButtons } from '@/components/TeamExportButtons';
import { CompetitionMailerTab } from '@/components/CompetitionMailerTab';
import {
  Trophy,
  Users2,
  Scale,
  Settings,
  Mail,
  PlusCircle,
  Trash2,
  Edit2,
  CheckCircle2,
  RotateCcw,
  ChevronRight,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Calendar,
  MapPin,
  Save,
  Loader2,
  Table,
  Link2,
  Copy,
  Check,
  QrCode,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';

export default function CompetitionHubPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const router = useRouter();

  const competitionId = Number(id);

  const [activeTab, setActiveTab] = useState<'overview' | 'teams' | 'judges' | 'criteria' | 'penalties' | 'mailer' | 'matrix'>('overview');
  const [data, setData] = useState<any>(null);
  const [resultsData, setResultsData] = useState<any>(null);
  const [penalties, setPenalties] = useState<any[]>([]);
  const [availableJudges, setAvailableJudges] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isRegLinkCopied, setIsRegLinkCopied] = useState(false);
  const [isTogglingReg, setIsTogglingReg] = useState(false);

  // Team Form State
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({
    id: null as number | null,
    name: '',
    reg_number: '',
    college: '',
    description: '',
    contact_email: '',
    members: [{ name: '', role: 'Lead', email: '', phone: '' }],
  });

  // Criteria Form State
  const [isCritModalOpen, setIsCritModalOpen] = useState(false);
  const [critForm, setCritForm] = useState({
    id: null as number | null,
    name: '',
    description: '',
    max_marks: 20,
    order_index: 1,
  });

  // Overview Edit State
  const [overviewForm, setOverviewForm] = useState({
    name: '',
    description: '',
    event_date: '',
    venue: '',
    status: 'Active',
    max_teams: 10,
    max_members_per_team: 0,
    max_judges: 5,
    is_results_published: false,
    is_finalized: false,
  });

  const loadCompetitionData = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const [res, jRes, rRes, pRes] = await Promise.all([
        fetch(`/api/competitions/${competitionId}`),
        fetch(`/api/competitions/${competitionId}/judges`),
        fetch(`/api/competitions/${competitionId}/results`),
        fetch(`/api/competitions/${competitionId}/penalties`),
      ]);

      if (res.status === 403) {
        const errJson = await res.json().catch(() => ({}));
        setAccessDenied(errJson.error || 'This competition is managed by another administrator.');
        return;
      }

      if (!res.ok) {
        throw new Error('Failed to load competition');
      }

      const [json, jJson, rJson, pJson] = await Promise.all([
        res.json(),
        jRes.ok ? jRes.json() : Promise.resolve({ availableJudges: [] }),
        rRes.ok ? rRes.json() : Promise.resolve({ results: null }),
        pRes.ok ? pRes.json() : Promise.resolve({ penalties: [] }),
      ]);

      setData(json);
      setOverviewForm({
        name: json.competition.name,
        description: json.competition.description || '',
        event_date: json.competition.event_date,
        venue: json.competition.venue,
        status: json.competition.status,
        max_teams: json.competition.max_teams,
        max_members_per_team: Number(json.competition.max_members_per_team) || 0,
        max_judges: json.competition.max_judges,
        is_results_published: json.competition.is_results_published,
        is_finalized: json.competition.is_finalized,
      });
      setAvailableJudges(jJson.availableJudges || []);
      setResultsData(rJson.results || null);
      setPenalties(pJson.penalties || []);
    } catch (e: any) {
      setMessage({ text: e.message || 'Error loading details', type: 'error' });
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      router.push('/login');
      return;
    }
    if (user?.role === 'admin' && competitionId) {
      loadCompetitionData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, competitionId]);

  // Handler: Save Overview Settings
  const handleSaveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await fetch(`/api/competitions/${competitionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(overviewForm),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to update competition');
      setMessage({ text: 'Competition settings updated successfully!', type: 'success' });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Delete Competition
  const handleDeleteCompetition = async () => {
    if (
      !confirm(
        `Permanently delete "${overviewForm.name}"? All teams, criteria, evaluations, and scores for this competition will be removed.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/competitions/${competitionId}`, { method: 'DELETE' });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to delete competition');
      router.push('/admin/competitions');
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Toggle Finalized / Lock
  const handleToggleFinalized = async () => {
    const nextState = !overviewForm.is_finalized;
    try {
      const res = await fetch(`/api/competitions/${competitionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_finalized: nextState }),
      });
      if (!res.ok) throw new Error('Failed to update finalized status');
      setMessage({
        text: nextState ? 'Competition finalized! All scores are now officially locked.' : 'Scores unlocked.',
        type: 'success',
      });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Toggle Self-Registration Link
  const handleToggleRegistration = async () => {
    const currentlyOpen = Boolean(data?.competition?.is_registration_open);
    const nextState = !currentlyOpen;
    const compStatus = data?.competition?.status;
    const compFinalized = Boolean(data?.competition?.is_finalized);

    // If enabling registration on a Completed/Locked competition, reopen it too after confirmation
    if (nextState && (compStatus === 'Completed' || compFinalized)) {
      const ok = confirm(
        'This competition is currently marked Completed or Scores Locked, which blocks the registration form.\n\nReopen the competition (set status to Active & unlock scores) and open team self-registration?'
      );
      if (!ok) return;
    }

    setIsTogglingReg(true);
    try {
      const payload =
        nextState && (compStatus === 'Completed' || compFinalized)
          ? { is_registration_open: true, status: 'Active', is_finalized: false }
          : { is_registration_open: nextState };

      const res = await fetch(`/api/competitions/${competitionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to update registration status');
      setMessage({
        text: nextState
          ? 'Public team self-registration is now OPEN! Share the link or QR code below.'
          : 'Public self-registration is now CLOSED. You can still add teams manually anytime.',
        type: 'success',
      });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setIsTogglingReg(false);
    }
  };

  // Handler: Toggle Publish Results
  const handleTogglePublished = async () => {
    const nextState = !overviewForm.is_results_published;
    try {
      const res = await fetch(`/api/competitions/${competitionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_results_published: nextState }),
      });
      if (!res.ok) throw new Error('Failed to toggle results publication');
      setMessage({
        text: nextState ? 'Results published to public page!' : 'Results hidden from public.',
        type: 'success',
      });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Add/Edit Team
  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = Boolean(teamForm.id);
      const url = `/api/competitions/${competitionId}/teams`;
      const method = isEdit ? 'PUT' : 'POST';
      const body = isEdit ? { ...teamForm, team_id: teamForm.id } : teamForm;

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to save team');

      setMessage({ text: isEdit ? 'Team updated successfully' : 'Team registered successfully', type: 'success' });
      setIsTeamModalOpen(false);
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Delete Team
  const handleDeleteTeam = async (teamId: number, teamName: string) => {
    if (!confirm(`Are you sure you want to delete team "${teamName}"? All their evaluation scores will be removed.`)) return;
    try {
      const res = await fetch(`/api/competitions/${competitionId}/teams?team_id=${teamId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete team');
      setMessage({ text: `Team "${teamName}" deleted`, type: 'success' });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Assign Judge
  const handleAssignJudge = async (judgeId: number) => {
    try {
      const res = await fetch(`/api/competitions/${competitionId}/judges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ judge_id: judgeId }),
      });
      if (!res.ok) throw new Error('Failed to assign judge');
      setMessage({ text: 'Judge assigned to panel', type: 'success' });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Unassign Judge
  const handleUnassignJudge = async (judgeId: number) => {
    if (!confirm('Remove this judge from the competition panel?')) return;
    try {
      const res = await fetch(`/api/competitions/${competitionId}/judges?judge_id=${judgeId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove judge');
      setMessage({ text: 'Judge removed from panel', type: 'success' });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Reopen Evaluation
  const handleReopenEvaluation = async (judgeId: number, teamId: number, judgeName: string, teamName: string) => {
    if (!confirm(`Reopen evaluation by ${judgeName} for ${teamName}? This will allow the judge to revise their submitted scores.`)) return;
    try {
      const res = await fetch(`/api/competitions/${competitionId}/reopen-evaluation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ judge_id: judgeId, team_id: teamId }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to reopen evaluation');
      setMessage({ text: resData.message || 'Evaluation reopened for editing', type: 'success' });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Save Criteria
  const handleSaveCriteria = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = Boolean(critForm.id);
      const url = `/api/competitions/${competitionId}/criteria`;
      const method = isEdit ? 'PUT' : 'POST';
      const body = isEdit ? { ...critForm, criterion_id: critForm.id } : critForm;

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to save criteria');

      setMessage({ text: isEdit ? 'Criterion updated' : 'Criterion added successfully', type: 'success' });
      setIsCritModalOpen(false);
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  // Handler: Delete Criteria
  const handleDeleteCriteria = async (critId: number, critName: string) => {
    if (!confirm(`Delete criterion "${critName}"?`)) return;
    try {
      const res = await fetch(`/api/competitions/${competitionId}/criteria?criterion_id=${critId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete criterion');
      setMessage({ text: 'Criterion deleted', type: 'success' });
      loadCompetitionData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  if (accessDenied) {
    return (
      <div className="flex-1 flex flex-col md:flex-row bg-slate-50">
        <AdminSidebar />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black text-slate-900 mb-1">Access Restricted</h2>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">{accessDenied}</p>
            <Link
              href="/admin/competitions"
              className="inline-flex items-center justify-center px-4 py-2 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors"
            >
              Back to My Competitions
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 bg-slate-50">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Loading Competition Hub...
          </p>
        </div>
      </div>
    );
  }

  const { competition, teams, criteria, judges, totalMaxMarks } = data;
  const publicBaseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || 'https://competition-judge-nu.vercel.app'
  ).replace(/\/+$/, '');
  const registrationUrl = `${publicBaseUrl}/register/${competitionId}`;
  const isRegOpen = Boolean(competition.is_registration_open);
  const isEventClosedForReg =
    competition.status === 'Completed' || Boolean(competition.is_finalized);
  const isRegActuallyLive = isRegOpen && !isEventClosedForReg;

  const handleCopyRegistrationUrl = () => {
    navigator.clipboard.writeText(registrationUrl);
    setIsRegLinkCopied(true);
    setTimeout(() => setIsRegLinkCopied(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row bg-slate-50">
      <AdminSidebar />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full overflow-x-hidden">
        {/* Breadcrumb Header */}
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
          <Link href="/admin/competitions" className="hover:text-slate-600 transition-colors">
            Competitions
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-800 font-bold truncate max-w-xs">{competition.name}</span>
        </div>

        {/* Competition Title & Control Bar */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <StatusBadge status={competition.status} size="md" />
              {competition.is_finalized ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-900 text-white">
                  <Lock className="w-3 h-3" /> Scores Locked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  <Unlock className="w-3 h-3 text-amber-600" /> Open for Evaluation
                </span>
              )}
              {competition.is_results_published && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  <Eye className="w-3 h-3 text-blue-600" /> Public Results Live
                </span>
              )}
            </div>

            <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
              {competition.name}
            </h1>
            <p className="text-xs text-slate-500 flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {competition.event_date}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {competition.venue}
              </span>
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleFinalized}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                competition.is_finalized
                  ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              {competition.is_finalized ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {competition.is_finalized ? 'Reopen Scoring' : 'Finalize & Lock'}
            </button>

            <button
              onClick={handleTogglePublished}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                competition.is_results_published
                  ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                  : 'bg-blue-600 hover:bg-blue-500 border-blue-600 text-white'
              }`}
            >
              {competition.is_results_published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {competition.is_results_published ? 'Unpublish Results' : 'Publish Results'}
            </button>

            <Link
              href={`/results/${competitionId}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-bold transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              Leaderboard & Podium
            </Link>
          </div>
        </div>

        {/* Global Notification Banner */}
        {message && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold mb-6 flex items-center justify-between ${
              message.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-slate-600">
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 gap-1 mb-6 overflow-x-auto pb-1">
          {[
            { key: 'overview', label: 'Overview & Settings', icon: Settings },
            { key: 'teams', label: `Teams (${teams.length})`, icon: Users2 },
            { key: 'judges', label: `Judges Panel (${judges.length})`, icon: Scale },
            { key: 'criteria', label: `Criteria (${criteria.length} - ${totalMaxMarks} Pts)`, icon: Trophy },
            { key: 'penalties', label: `Penalties${penalties.length > 0 ? ` (${penalties.length})` : ''}`, icon: AlertTriangle },
            { key: 'mailer', label: 'Mailer', icon: Mail },
            { key: 'matrix', label: 'Live Scoring Matrix', icon: Table },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-bold border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? 'border-blue-600 text-blue-600 bg-white shadow-2xs'
                    : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW & SETTINGS */}
        {activeTab === 'overview' && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs max-w-3xl">
            <h2 className="text-base font-extrabold text-slate-900 mb-4">
              Competition Details & Configuration
            </h2>

            <form onSubmit={handleSaveOverview} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Competition Name
                </label>
                <input
                  type="text"
                  required
                  value={overviewForm.name}
                  onChange={(e) => setOverviewForm({ ...overviewForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={overviewForm.description}
                  onChange={(e) => setOverviewForm({ ...overviewForm, description: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Event Date
                  </label>
                  <input
                    type="date"
                    required
                    value={overviewForm.event_date}
                    onChange={(e) => setOverviewForm({ ...overviewForm, event_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Venue
                  </label>
                  <input
                    type="text"
                    required
                    value={overviewForm.venue}
                    onChange={(e) => setOverviewForm({ ...overviewForm, venue: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Competition Status
                  </label>
                  <select
                    value={overviewForm.status}
                    onChange={(e) => setOverviewForm({ ...overviewForm, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                  >
                    <option value="Upcoming">Upcoming</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Max Teams Capacity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={overviewForm.max_teams}
                    onChange={(e) => setOverviewForm({ ...overviewForm, max_teams: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Max Members / Team
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={overviewForm.max_members_per_team}
                    onChange={(e) =>
                      setOverviewForm({ ...overviewForm, max_members_per_team: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                  <span className="text-[10px] text-slate-400">0 = unlimited</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Max Judges Capacity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={overviewForm.max_judges}
                    onChange={(e) => setOverviewForm({ ...overviewForm, max_judges: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </form>

            {/* Danger Zone */}
            <div className="mt-6 pt-5 border-t border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-rose-700 uppercase tracking-wider">
                  Danger Zone
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permanently delete this competition and all of its teams, criteria, and scores.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDeleteCompetition}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 rounded-xl text-xs font-bold transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Competition
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: TEAMS MANAGEMENT */}
        {activeTab === 'teams' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Participating Teams Directory
                </h2>
                <p className="text-xs text-slate-500">
                  Share the self-registration link so teams sign up themselves — or add teams manually anytime.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <TeamExportButtons
                  competitionName={competition.name}
                  eventDate={competition.event_date}
                  venue={competition.venue}
                  adminName={competition.created_by_name}
                  adminEmail={competition.created_by_email}
                  teams={teams}
                />

                <button
                  onClick={() => {
                    setTeamForm({
                      id: null,
                      name: '',
                      reg_number: `REG-${Math.floor(100 + Math.random() * 900)}`,
                      college: '',
                      description: '',
                      contact_email: '',
                      members: [{ name: '', role: 'Team Lead', email: '', phone: '' }],
                    });
                    setIsTeamModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-xs transition-all shrink-0"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Team Manually
                </button>
              </div>
            </div>

            {/* Public Self-Registration Link & QR Banner */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      <Link2 className="w-4 h-4 text-blue-600" />
                      Public Team Self-Registration Link
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isRegActuallyLive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {isRegActuallyLive ? 'Open for Signups' : 'Closed'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 max-w-xl">
                    <span className="text-xs font-mono text-slate-700 truncate flex-1">
                      {registrationUrl}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyRegistrationUrl}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 shrink-0"
                    >
                      {isRegLinkCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    QR Code
                  </button>
                  <a
                    href={registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Form
                  </a>
                  <button
                    type="button"
                    disabled={isTogglingReg}
                    onClick={handleToggleRegistration}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
                      isRegActuallyLive
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {isTogglingReg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {isRegActuallyLive ? 'Close Registration' : 'Open Registration'}
                  </button>
                </div>
              </div>

              {isEventClosedForReg && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    <strong>Why the form shows &ldquo;Registration Closed&rdquo;:</strong> This competition is currently marked{' '}
                    <strong>{competition.status}</strong>
                    {competition.is_finalized ? ' with scores locked' : ''}. Click{' '}
                    <strong>Open Registration</strong> to automatically reopen it for team signups.
                  </span>
                </div>
              )}
            </div>

            {teams.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                <Users2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No teams registered yet.</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Share the registration link/QR code above or add your first team manually.
                </p>
                <button
                  onClick={() => {
                    setTeamForm({
                      id: null,
                      name: '',
                      reg_number: `REG-${Math.floor(100 + Math.random() * 900)}`,
                      college: '',
                      description: '',
                      contact_email: '',
                      members: [{ name: '', role: 'Team Lead', email: '', phone: '' }],
                    });
                    setIsTeamModalOpen(true);
                  }}
                  className="mt-3 px-3.5 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold"
                >
                  Add First Team
                </button>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Team ID / Reg #</th>
                      <th className="px-4 py-3">Team Name &amp; College</th>
                      <th className="px-4 py-3">Contact Email</th>
                      <th className="px-4 py-3">Members</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teams.map((t: any) => (
                      <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">
                          {t.reg_number}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-extrabold text-slate-900 block text-sm">
                            {t.name}
                          </span>
                          {t.college && (
                            <span className="text-[11px] font-semibold text-blue-700 block">
                              {t.college}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 line-clamp-1">
                            {t.description || 'No description'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {t.contact_email || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {t.members_count || 0} member{t.members_count === 1 ? '' : 's'}
                          </span>
                          {Array.isArray(t.members) && t.members.length > 0 && (
                            <span className="block text-[10px] text-slate-400 mt-0.5 truncate max-w-[180px]" title={t.members.map((m: any) => m.name).join(', ')}>
                              {t.members.map((m: any) => m.name).join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setTeamForm({
                                  id: t.id,
                                  name: t.name,
                                  reg_number: t.reg_number,
                                  college: t.college || '',
                                  description: t.description || '',
                                  contact_email: t.contact_email || '',
                                  members: t.members || [],
                                });
                                setIsTeamModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit team"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteTeam(t.id, t.name)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete team"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: JUDGES PANEL MANAGEMENT */}
        {activeTab === 'judges' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Assigned Evaluation Panel
                </h2>
                <p className="text-xs text-slate-500">
                  Each judge evaluates teams independently with isolated scorecards.
                </p>
              </div>

              {availableJudges.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    id="assignJudgeSelect"
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-800 font-medium"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAssignJudge(Number(e.target.value));
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="" disabled>
                      + Assign Registered Judge...
                    </option>
                    {availableJudges.map((j) => (
                      <option key={j.judge_id} value={j.judge_id}>
                        {j.full_name} ({j.organization})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {judges.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                <Scale className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No judges assigned to this competition.</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Assign judges from your system directory so they can log in and begin scoring.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {judges.map((j: any) => {
                  const submittedCount = j.submitted_evaluations_count || 0;
                  const totalTeams = teams.length;
                  const pct = totalTeams > 0 ? Math.round((submittedCount / totalTeams) * 100) : 0;

                  return (
                    <div
                      key={j.judge_id}
                      className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
                            Judge #{j.judge_id}
                          </span>
                          <button
                            onClick={() => handleUnassignJudge(j.judge_id)}
                            className="text-slate-400 hover:text-rose-600 text-xs font-semibold"
                            title="Remove from panel"
                          >
                            Remove
                          </button>
                        </div>

                        <h3 className="font-extrabold text-slate-900 text-base">
                          {j.full_name}
                        </h3>
                        <p className="text-xs text-slate-500 mb-1">{j.organization || 'Independent'}</p>
                        <p className="text-[11px] text-slate-400 font-mono mb-4">{j.email}</p>

                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 mb-4">
                          <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                            <span>Scoring Progress</span>
                            <span className="text-blue-600">
                              {submittedCount} / {totalTeams} Teams ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-mono text-[10px]">
                          User: @{j.username}
                        </span>
                        <span className="text-emerald-700 font-bold text-[11px] flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Active Panelist
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: JUDGING CRITERIA */}
        {activeTab === 'criteria' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Custom Evaluation Criteria
                </h2>
                <p className="text-xs text-slate-500">
                  Total maximum marks are calculated automatically across all criteria.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="bg-blue-50 border border-blue-200 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-blue-900">
                  Total Max Marks: <span className="text-blue-600 text-sm">{totalMaxMarks}</span> pts
                </div>

                <button
                  onClick={() => {
                    setCritForm({
                      id: null,
                      name: '',
                      description: '',
                      max_marks: 20,
                      order_index: criteria.length + 1,
                    });
                    setIsCritModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-xs transition-all"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Criterion
                </button>
              </div>
            </div>

            {criteria.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                <Trophy className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No criteria defined yet.</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Add criteria like Innovation, Technical Implementation, Presentation, etc.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px]">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Criterion Name</th>
                      <th className="px-4 py-3">Description / Rubric Notes</th>
                      <th className="px-4 py-3 text-right">Maximum Marks</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {criteria.map((c: any, index: number) => (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-slate-400">
                          {c.order_index || index + 1}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900 text-sm">
                          {c.name}
                        </td>
                        <td className="px-4 py-3 text-slate-500 max-w-md">
                          {c.description || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-black text-slate-900 text-sm">
                          <span className="px-2 py-1 rounded-lg bg-slate-100">
                            {c.max_marks} pts
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setCritForm({
                                  id: c.id,
                                  name: c.name,
                                  description: c.description || '',
                                  max_marks: c.max_marks,
                                  order_index: c.order_index,
                                });
                                setIsCritModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit criterion"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteCriteria(c.id, c.name)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete criterion"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold border-t-2 border-slate-200">
                      <td colSpan={3} className="px-4 py-3 text-right uppercase tracking-wider text-slate-700">
                        Total Maximum Marks (Sum):
                      </td>
                      <td className="px-4 py-3 text-right text-blue-700 font-black text-base">
                        {totalMaxMarks} pts
                      </td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4.5: PENALTIES, ABSENT & DISQUALIFIED */}
        {activeTab === 'penalties' && (
          <PenaltiesAndStatusTab
            competitionId={competitionId}
            isFinalized={Boolean(competition.is_finalized)}
            teams={teams}
            penalties={penalties}
            resultsData={resultsData}
            onRefresh={() => loadCompetitionData(true)}
            onNotify={(msg) => setMessage(msg)}
          />
        )}

        {/* TAB 5: LIVE SCORING MATRIX */}
        {activeTab === 'matrix' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Live Multi-Judge Score Matrix
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time marks entered by all evaluators. Admin can reopen any submitted evaluation if revisions are needed.
                </p>
              </div>

              <Link
                href={`/results/${competitionId}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                View Full Leaderboard & Podium
              </Link>
            </div>

            {resultsData ? (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                {resultsData.is_provisional && (
                  <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-800 font-semibold flex items-center justify-between">
                    <span>
                      ⚠️ <b>PROVISIONAL STANDINGS</b>: {resultsData.pending_evaluations_count} evaluation(s) pending submission.
                    </span>
                    <span className="text-[11px] font-mono">
                      Completion: {resultsData.completion_percentage}%
                    </span>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-900 text-white font-bold uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Rank</th>
                        <th className="px-4 py-3">Team Name</th>
                        <th className="px-4 py-3">Reg ID</th>
                        {resultsData.results[0]?.judge_scores.map((js: any, idx: number) => (
                          <th key={js.judge_id} className="px-4 py-3 text-center">
                            Judge {idx + 1}: {js.judge_name}
                          </th>
                        ))}
                        <th className="px-4 py-3 text-center">Penalty</th>
                        <th className="px-4 py-3 text-right">Final Score</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {resultsData.results.map((r: any) => {
                        const pStatus = r.participation_status || 'active';
                        const isInactive = pStatus !== 'active';
                        return (
                        <tr key={r.team_id} className={pStatus === 'disqualified' ? 'bg-rose-50/40' : pStatus === 'absent' ? 'bg-slate-50/80 opacity-80' : 'hover:bg-slate-50/80 transition-colors'}>
                          <td className="px-4 py-3 font-mono font-black text-slate-900">
                            {isInactive ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <>#{r.rank} {r.is_tied && <span className="text-amber-600 text-[10px]">(Tied)</span>}</>
                            )}
                          </td>
                          <td className="px-4 py-3 font-extrabold text-slate-900">
                            {r.team_name}
                            {r.status_reason && isInactive && (
                              <span className="block text-[10px] font-normal text-slate-500">{r.status_reason}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-500">
                            {r.reg_number}
                          </td>
                          {r.judge_scores.map((js: any) => (
                            <td key={js.judge_id} className="px-4 py-3 text-center">
                              {js.status === 'submitted' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="font-extrabold text-slate-900 text-sm">
                                    {js.total_score}
                                  </span>
                                  <button
                                    onClick={() => handleReopenEvaluation(js.judge_id, r.team_id, js.judge_name, r.team_name)}
                                    className="p-1 text-slate-400 hover:text-amber-600 rounded"
                                    title="Reopen evaluation for edit"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : js.status === 'draft' ? (
                                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                                  Draft ({js.total_score})
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-400 text-[10px]">
                                  {pStatus === 'absent' ? 'Skipped' : 'Pending'}
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-center">
                            {r.penalty_marks > 0 ? (
                              <span
                                className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-black text-[11px]"
                                title={(r.penalties || []).map((p: any) => `-${p.marks} ${p.category}`).join(', ')}
                              >
                                -{r.penalty_marks}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-black text-slate-900 text-base">
                            {isInactive ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : (
                              <>
                                {r.final_score}
                                {r.penalty_marks > 0 && (
                                  <span className="block text-[10px] font-normal text-slate-400">
                                    Gross {r.gross_score}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {pStatus === 'disqualified' ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold uppercase">
                                Disqualified
                              </span>
                            ) : pStatus === 'absent' ? (
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold uppercase">
                                Absent
                              </span>
                            ) : r.is_fully_evaluated ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                Complete
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                                Incomplete
                              </span>
                            )}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto mb-2" />
                <p className="text-xs text-slate-500">Calculating scoring matrix...</p>
              </div>
            )}
          </div>
        )}

        {/* TAB: MAILER */}
        {activeTab === 'mailer' && (
          <CompetitionMailerTab
            competitionId={competitionId}
            competitionName={competition.name}
            adminName={user?.full_name || competition.created_by_name}
            adminEmail={user?.email || competition.created_by_email}
            teams={teams}
          />
        )}

        {/* Modal: Add/Edit Team */}
        {isTeamModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="font-bold text-slate-900 text-base">
                  {teamForm.id ? 'Edit Team Details' : 'Add Participating Team'}
                </h2>
                <button
                  onClick={() => setIsTeamModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveTeam} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Team Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={teamForm.name}
                    onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                    placeholder="e.g. Team Quantum"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    College / Institution
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={teamForm.college}
                    onChange={(e) => setTeamForm({ ...teamForm, college: e.target.value })}
                    placeholder="e.g. St. Xavier's College, Mumbai"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Registration Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={teamForm.reg_number}
                      onChange={(e) => setTeamForm({ ...teamForm, reg_number: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Contact Email
                    </label>
                    <input
                      type="email"
                      value={teamForm.contact_email}
                      onChange={(e) => setTeamForm({ ...teamForm, contact_email: e.target.value })}
                      placeholder="lead@college.edu"
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Project / Team Description
                  </label>
                  <textarea
                    rows={2}
                    value={teamForm.description}
                    onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })}
                    placeholder="Brief description of their project or solution..."
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                {/* Team Members List */}
                <div>
                  {(() => {
                    const maxMembers = Number(competition.max_members_per_team) || 0;
                    const atLimit = maxMembers > 0 && teamForm.members.length >= maxMembers;
                    return (
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Team Members ({teamForm.members.length}
                          {maxMembers > 0 ? ` / ${maxMembers}` : ''})
                        </label>
                        <button
                          type="button"
                          disabled={atLimit}
                          onClick={() =>
                            setTeamForm({
                              ...teamForm,
                              members: [...teamForm.members, { name: '', role: 'Member', email: '', phone: '' }],
                            })
                          }
                          className="text-xs text-blue-600 font-bold hover:underline disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
                        >
                          {atLimit ? `Max ${maxMembers} reached` : '+ Add Member'}
                        </button>
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    {teamForm.members.map((m, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Member Name"
                          value={m.name}
                          onChange={(e) => {
                            const newM = [...teamForm.members];
                            newM[idx].name = e.target.value;
                            setTeamForm({ ...teamForm, members: newM });
                          }}
                          className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                        />
                        <input
                          type="text"
                          placeholder="Role (e.g. Lead)"
                          value={m.role}
                          onChange={(e) => {
                            const newM = [...teamForm.members];
                            newM[idx].role = e.target.value;
                            setTeamForm({ ...teamForm, members: newM });
                          }}
                          className="w-28 px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                        />
                        {teamForm.members.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const newM = teamForm.members.filter((_, i) => i !== idx);
                              setTeamForm({ ...teamForm, members: newM });
                            }}
                            className="text-rose-500 hover:text-rose-700 p-1"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTeamModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Save Team
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Add/Edit Criteria */}
        {isCritModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="font-bold text-slate-900 text-base">
                  {critForm.id ? 'Edit Judging Criterion' : 'Add Judging Criterion'}
                </h2>
                <button
                  onClick={() => setIsCritModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveCriteria} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Criterion Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={critForm.name}
                    onChange={(e) => setCritForm({ ...critForm, name: e.target.value })}
                    placeholder="e.g. Technical Feasibility"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Description / Evaluation Rubric
                  </label>
                  <textarea
                    rows={2}
                    value={critForm.description}
                    onChange={(e) => setCritForm({ ...critForm, description: e.target.value })}
                    placeholder="What should evaluators look for?"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Maximum Marks *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      required
                      value={critForm.max_marks}
                      onChange={(e) => setCritForm({ ...critForm, max_marks: Number(e.target.value) })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Display Order
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={critForm.order_index}
                      onChange={(e) => setCritForm({ ...critForm, order_index: Number(e.target.value) })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCritModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Save Criterion
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        <QrCodeModal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
          title={competition.name}
          url={registrationUrl}
        />
      </main>
    </div>
  );
}
