'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { JudgeSidebar } from '@/components/JudgeSidebar';
import { StatusBadge } from '@/components/StatusBadge';
import {
  Scale,
  ArrowLeft,
  Save,
  CheckCircle2,
  Lock,
  AlertCircle,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Loader2,
  Trophy,
} from 'lucide-react';

interface Criterion {
  id: number;
  name: string;
  description: string;
  max_marks: number;
  order_index: number;
}

interface TeamMember {
  id: number;
  name: string;
  role: string;
  email: string;
}

interface TeamEvaluation {
  id: number | null;
  status: 'pending' | 'draft' | 'submitted';
  feedback: string;
  total_score: number;
  scores: Record<number, number>;
  submitted_at: string | null;
}

interface TeamItem {
  id: number;
  name: string;
  reg_number: string;
  description: string;
  participation_status?: 'active' | 'absent' | 'disqualified';
  status_reason?: string;
  members?: TeamMember[];
  evaluation: TeamEvaluation;
}

export default function JudgeEvaluationPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const router = useRouter();

  const competitionId = Number(id);

  const [competition, setCompetition] = useState<any>(null);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [stats, setStats] = useState({
    totalTeams: 0,
    evaluatedCount: 0,
    pendingCount: 0,
    progressPct: 0,
  });

  // Local state for interactive editing: teamId -> { scores: { critId: number }, feedback: string }
  const [draftState, setDraftState] = useState<
    Record<number, { scores: Record<number, number>; feedback: string }>
  >({});
  const [expandedFeedback, setExpandedFeedback] = useState<Record<number, boolean>>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState<number | 'all' | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Submit confirmation modals
  const [confirmSubmitTeam, setConfirmSubmitTeam] = useState<TeamItem | null>(null);
  const [confirmSubmitAll, setConfirmSubmitAll] = useState(false);
  const [isSubmittingAll, setIsSubmittingAll] = useState(false);

  const loadEvaluations = async () => {
    try {
      setIsLoading(true);
      setMessage(null);
      const res = await fetch(`/api/judge/evaluations?competition_id=${competitionId}`);
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to load evaluation table');
      }

      const data = await res.json();
      setCompetition(data.competition);
      setCriteria(data.criteria || []);
      setTeams(data.teams || []);
      setStats(data.stats || { totalTeams: 0, evaluatedCount: 0, pendingCount: 0, progressPct: 0 });

      // Initialize draft editing state for each team
      const initialDraft: Record<number, { scores: Record<number, number>; feedback: string }> = {};
      for (const t of data.teams || []) {
        const existingScores = t.evaluation?.scores || {};
        const populatedScores: Record<number, number> = {};
        for (const c of data.criteria || []) {
          populatedScores[c.id] = existingScores[c.id] !== undefined ? Number(existingScores[c.id]) : 0;
        }

        initialDraft[t.id] = {
          scores: populatedScores,
          feedback: t.evaluation?.feedback || '',
        };
      }
      setDraftState(initialDraft);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'judge')) {
      router.push('/login');
      return;
    }
    if (user && user.role === 'judge') {
      loadEvaluations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, router, competitionId]);

  // Handle score change with validation against max marks
  const handleScoreChange = (teamId: number, criterionId: number, maxMarks: number, rawValue: string) => {
    let num = parseFloat(rawValue);
    if (isNaN(num)) num = 0;
    if (num < 0) num = 0;
    if (num > maxMarks) num = maxMarks; // auto clamp to max

    setDraftState((prev) => {
      const currentTeam = prev[teamId] || { scores: {}, feedback: '' };
      return {
        ...prev,
        [teamId]: {
          ...currentTeam,
          scores: {
            ...currentTeam.scores,
            [criterionId]: num,
          },
        },
      };
    });
  };

  const handleFeedbackChange = (teamId: number, feedback: string) => {
    setDraftState((prev) => {
      const currentTeam = prev[teamId] || { scores: {}, feedback: '' };
      return {
        ...prev,
        [teamId]: {
          ...currentTeam,
          feedback,
        },
      };
    });
  };

  // Calculate live total for a team
  const calculateLiveTotal = (teamId: number): number => {
    const teamDraft = draftState[teamId];
    if (!teamDraft) return 0;
    return Object.values(teamDraft.scores).reduce((sum, val) => sum + (Number(val) || 0), 0);
  };

  const totalMaxMarks = criteria.reduce((sum, c) => sum + Number(c.max_marks), 0);
  const isCompetitionActive = competition?.status === 'Active';
  const isScoringDisabled = Boolean(competition?.is_finalized) || !isCompetitionActive;
  const activeDraftTeams = teams.filter(
    (t) => (t.participation_status || 'active') === 'active' && t.evaluation?.status === 'draft'
  );
  const activePendingTeams = teams.filter(
    (t) => (t.participation_status || 'active') === 'active' && t.evaluation?.status === 'pending'
  );

  // Submit all saved draft evaluations permanently in one batch
  const handleSubmitAllDrafts = async () => {
    try {
      setIsSubmittingAll(true);
      setMessage(null);
      const res = await fetch('/api/judge/evaluations/submit-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competition_id: competitionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit draft evaluations');

      setConfirmSubmitAll(false);
      setMessage({
        text: data.message || 'All draft evaluations permanently submitted!',
        type: 'success',
      });
      await loadEvaluations();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setIsSubmittingAll(false);
    }
  };

  // Save draft for a specific team
  const handleSaveDraft = async (teamId: number) => {
    const draft = draftState[teamId];
    if (!draft) return;

    try {
      setIsSaving(teamId);
      setMessage(null);

      const res = await fetch('/api/judge/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          competition_id: competitionId,
          team_id: teamId,
          scores: draft.scores,
          feedback: draft.feedback,
          action: 'save_draft',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save draft');

      setMessage({ text: data.message || 'Draft saved successfully.', type: 'success' });
      await loadEvaluations();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setIsSaving(null);
    }
  };

  // Submit final evaluation for a specific team
  const handleSubmitEvaluation = async (teamId: number) => {
    const draft = draftState[teamId];
    if (!draft) return;

    try {
      setIsSaving(teamId);
      setMessage(null);

      const res = await fetch('/api/judge/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          competition_id: competitionId,
          team_id: teamId,
          scores: draft.scores,
          feedback: draft.feedback,
          action: 'submit',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit evaluation');

      setMessage({ text: data.message || 'Evaluation officially submitted and locked.', type: 'success' });
      setConfirmSubmitTeam(null);
      await loadEvaluations();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setIsSaving(null);
    }
  };

  // Save all un-submitted rows as drafts
  const handleSaveAllDrafts = async () => {
    try {
      setIsSaving('all');
      setMessage(null);

      for (const t of teams) {
        if ((t.participation_status || 'active') === 'active' && t.evaluation.status !== 'submitted') {
          const draft = draftState[t.id];
          if (draft) {
            await fetch('/api/judge/evaluations', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                competition_id: competitionId,
                team_id: t.id,
                scores: draft.scores,
                feedback: draft.feedback,
                action: 'save_draft',
              }),
            });
          }
        }
      }

      setMessage({ text: 'All evaluation drafts saved successfully.', type: 'success' });
      await loadEvaluations();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setIsSaving(null);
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
      <JudgeSidebar />

      <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 overflow-x-hidden">
        {/* Navigation Breadcrumb */}
        <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/judge"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Assigned Competitions
          </Link>

          {competition?.is_results_published ? (
            <Link
              href="/public"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition-colors"
            >
              <Trophy className="w-3.5 h-3.5" />
              View Public Leaderboard
            </Link>
          ) : null}
        </div>

        {/* Competition Header Card */}
        {competition && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs mb-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={competition.status} />
                  <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full">
                    Max Score: {totalMaxMarks} Marks
                  </span>
                  {competition.is_finalized ? (
                    <span className="text-xs font-bold text-white bg-slate-900 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Scores Finalized & Locked
                    </span>
                  ) : null}
                </div>

                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  {competition.name}
                </h1>
                <p className="text-xs text-slate-500 max-w-3xl leading-relaxed">
                  {competition.description}
                </p>
                <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                  <span>Venue: <strong className="text-slate-700">{competition.venue}</strong></span>
                  <span>•</span>
                  <span>Date: <strong className="text-slate-700">{competition.event_date}</strong></span>
                  <span>•</span>
                  <span>Criteria: <strong className="text-slate-700">{criteria.length} Rubrics</strong></span>
                </div>
              </div>

              {/* Progress Summary Card */}
              <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl w-full lg:w-auto lg:min-w-[260px] shrink-0">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-2">
                  <span>Your Evaluation Progress</span>
                  <span className="text-blue-600">{stats.progressPct}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2.5 mb-2 overflow-hidden">
                  <div
                    className="bg-blue-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${stats.progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                  <span>{stats.evaluatedCount} Submitted</span>
                  <span>{stats.pendingCount} Pending</span>
                </div>

                {stats.pendingCount > 0 && !isScoringDisabled && (
                  <button
                    onClick={handleSaveAllDrafts}
                    disabled={isSaving === 'all'}
                    className="w-full mt-3 flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                  >
                    {isSaving === 'all' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save All Drafts</span>
                  </button>
                )}
              </div>
            </div>

            {!isCompetitionActive && (
              <div
                className={`mt-5 p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2.5 ${
                  competition.status === 'Upcoming'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {competition.status === 'Upcoming'
                    ? 'Judging is not open yet. You can view the assigned teams below, and score entry will unlock once the administrator sets this competition status to Active.'
                    : 'This competition is marked Completed. Scoring is permanently closed and read-only.'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Feedback Alert */}
        {message && (
          <div
            className={`p-4 mb-6 rounded-xl border flex items-center justify-between ${
              message.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2.5 text-sm font-medium">
              {message.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
            <button
              onClick={() => setMessage(null)}
              className="text-xs font-bold uppercase tracking-wider hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Live Evaluation Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Official Evaluation Table
              </h2>
              <p className="text-xs text-slate-500">
                Enter numerical marks per criterion. Scores auto-total in real time. Submit when ready to lock.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Submitted ({stats.evaluatedCount})
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Draft / Pending ({stats.pendingCount})
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-100/80 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 min-w-[200px]">Team Name & Info</th>
                  {criteria.map((c) => (
                    <th key={c.id} className="py-3.5 px-3 text-center min-w-[130px]" title={c.description}>
                      <div>{c.name}</div>
                      <div className="text-[10px] text-blue-600 font-bold lowercase">
                        (max {c.max_marks})
                      </div>
                    </th>
                  ))}
                  <th className="py-3.5 px-3 text-center min-w-[100px] bg-blue-50/50">
                    <div>Total</div>
                    <div className="text-[10px] text-blue-700 font-bold">(/ {totalMaxMarks})</div>
                  </th>
                  <th className="py-3.5 px-3 text-center min-w-[120px]">Status</th>
                  <th className="py-3.5 px-4 text-right min-w-[170px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={criteria.length + 4} className="text-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto mb-2" />
                      <p className="text-xs text-slate-500">Loading evaluation sheets...</p>
                    </td>
                  </tr>
                ) : teams.length === 0 ? (
                  <tr>
                    <td colSpan={criteria.length + 4} className="text-center py-12 text-slate-500">
                      <Scale className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-slate-700">No teams registered</p>
                      <p className="text-xs text-slate-400 mt-1">Teams added by the administrator will appear here for evaluation.</p>
                    </td>
                  </tr>
                ) : (
                  teams.map((team) => {
                    const pStatus = team.participation_status || 'active';
                    const isAbsent = pStatus === 'absent';
                    const isDisqualified = pStatus === 'disqualified';
                    const isInactiveTeam = isAbsent || isDisqualified;
                    const isSubmitted = team.evaluation?.status === 'submitted';
                    const isDraft = team.evaluation?.status === 'draft';
                    const isLocked = isInactiveTeam || isSubmitted || isScoringDisabled;
                    const teamDraft = draftState[team.id] || { scores: {}, feedback: '' };
                    const liveTotal = calculateLiveTotal(team.id);

                    const isFeedbackOpen = Boolean(expandedFeedback[team.id]);

                    return (
                      <React.Fragment key={team.id}>
                        <tr
                          className={`hover:bg-slate-50/70 transition-colors ${
                            isDisqualified
                              ? 'bg-rose-50/40'
                              : isAbsent
                              ? 'bg-slate-100/60 opacity-80'
                              : isSubmitted
                              ? 'bg-emerald-50/20'
                              : isDraft
                              ? 'bg-amber-50/20'
                              : ''
                          }`}
                        >
                          {/* Team Details */}
                          <td className="py-3.5 px-4">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{team.name}</span>
                                {isSubmitted && (
                                  <span title="Submitted and locked">
                                    <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded w-fit mt-0.5">
                                {team.reg_number}
                              </div>
                              {team.description && (
                                <p className="text-[11px] text-slate-400 truncate max-w-[200px] mt-1" title={team.description}>
                                  {team.description}
                                </p>
                              )}

                              {/* Feedback toggle button */}
                              <div className="flex items-center gap-2 mt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedFeedback((prev) => ({ ...prev, [team.id]: !isFeedbackOpen }))
                                  }
                                  className={`text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                                    teamDraft.feedback
                                      ? 'text-blue-600 font-bold'
                                      : 'text-slate-400 hover:text-slate-600'
                                  }`}
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>{teamDraft.feedback ? 'Edit Remarks' : '+ Add Remarks'}</span>
                                  {isFeedbackOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                              </div>
                            </div>
                          </td>

                          {/* Dynamic Criteria Input Cells */}
                          {criteria.map((c) => {
                            const currentScore = teamDraft.scores[c.id] ?? 0;
                            const isOverMax = currentScore > c.max_marks;

                            return (
                              <td key={c.id} className="py-3 px-3 text-center">
                                <div className="inline-block relative">
                                  <input
                                    type="number"
                                    min="0"
                                    max={c.max_marks}
                                    step="0.5"
                                    disabled={isLocked}
                                    value={currentScore === 0 && !isSubmitted && !isDraft ? '' : currentScore}
                                    placeholder="0"
                                    onChange={(e) =>
                                      handleScoreChange(team.id, c.id, c.max_marks, e.target.value)
                                    }
                                    className={`w-20 px-2 py-1.5 text-center text-sm font-bold rounded-xl border transition-all ${
                                      isLocked
                                        ? 'bg-slate-100/90 text-slate-800 border-slate-200 cursor-not-allowed shadow-none'
                                        : isOverMax
                                        ? 'bg-rose-50 border-rose-400 text-rose-700 ring-2 ring-rose-200'
                                        : 'bg-white border-slate-300 hover:border-blue-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-slate-900 shadow-xs'
                                    }`}
                                  />
                                </div>
                              </td>
                            );
                          })}

                          {/* Total Marks (Auto Calculated) */}
                          <td className="py-3 px-3 text-center bg-blue-50/40">
                            <span
                              className={`inline-block px-3 py-1 rounded-xl font-black text-sm ${
                                isSubmitted
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : liveTotal > 0
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {liveTotal}
                            </span>
                          </td>

                          {/* Evaluation Status Badge */}
                          <td className="py-3 px-3 text-center">
                            {isDisqualified ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                Disqualified
                              </span>
                            ) : isAbsent ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-600 border border-slate-300">
                                Absent
                              </span>
                            ) : isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Submitted
                              </span>
                            ) : isDraft ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Save className="w-3.5 h-3.5 text-amber-600" />
                                Draft Saved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                Pending
                              </span>
                            )}
                          </td>

                          {/* Actions: Save Draft / Submit */}
                          <td className="py-3 px-4 text-right">
                            {isAbsent ? (
                              <span className="text-[11px] font-semibold text-slate-500">
                                No Scoring Needed
                              </span>
                            ) : isDisqualified ? (
                              <span className="text-[11px] font-semibold text-rose-600">
                                Excluded (DQ)
                              </span>
                            ) : isLocked ? (
                              <div className="flex items-center justify-end gap-1.5 text-xs text-slate-400 font-semibold">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Locked</span>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveDraft(team.id)}
                                  disabled={isSaving === team.id}
                                  className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all disabled:opacity-50"
                                  title="Save progress without submitting"
                                >
                                  {isSaving === team.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    'Save Draft'
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setConfirmSubmitTeam(team)}
                                  disabled={liveTotal === 0 || isSaving === team.id}
                                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                  title={liveTotal === 0 ? 'Enter marks to submit' : 'Submit final evaluation'}
                                >
                                  Submit
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>

                        {/* Collapsible Feedback Drawer Row */}
                        {isFeedbackOpen && (
                          <tr className="bg-slate-50/80">
                            <td colSpan={criteria.length + 4} className="px-6 py-3 border-b border-slate-200">
                              <div className="max-w-2xl">
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  Qualitative Feedback & Comments for {team.name} (Optional)
                                </label>
                                <textarea
                                  rows={2}
                                  disabled={isLocked}
                                  value={teamDraft.feedback}
                                  onChange={(e) => handleFeedbackChange(team.id, e.target.value)}
                                  placeholder="Provide constructive feedback, key strengths, technical observations, or suggestions..."
                                  className={`w-full px-3 py-2 text-xs rounded-xl border ${
                                    isLocked
                                      ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed'
                                      : 'bg-white border-slate-300 focus:border-blue-500 text-slate-900 focus:outline-hidden'
                                  }`}
                                />
                                {!isLocked && (
                                  <div className="flex justify-end gap-2 mt-2">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveDraft(team.id)}
                                      className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold rounded-lg"
                                    >
                                      Save Remarks as Draft
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Common Final Submit Bar for All Draft Evaluations */}
          {!isScoringDisabled && activeDraftTeams.length > 0 && (
            <div className="p-4 sm:p-5 bg-slate-900 text-white border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h3 className="text-sm font-extrabold">
                  Ready to finalize? {activeDraftTeams.length} draft evaluation
                  {activeDraftTeams.length === 1 ? '' : 's'} saved
                </h3>
                <p className="text-xs text-slate-300">
                  Submit all saved draft scores permanently in one step.
                  {activePendingTeams.length > 0 && (
                    <span className="text-amber-300 font-semibold">
                      {' '}
                      ({activePendingTeams.length} team
                      {activePendingTeams.length === 1 ? '' : 's'} still pending without a draft.)
                    </span>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setConfirmSubmitAll(true)}
                disabled={isSubmittingAll}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all shrink-0 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                Submit All Drafts ({activeDraftTeams.length})
              </button>
            </div>
          )}
        </div>

        {/* Warning Modal: Submit All Draft Evaluations Permanently */}
        {confirmSubmitAll && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="p-6 space-y-4">
                <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>

                <div className="text-center space-y-1">
                  <h3 className="text-lg font-black text-slate-900">
                    Submit All Draft Scores Permanently?
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    All saved draft scores for{' '}
                    <strong>
                      {activeDraftTeams.length} team{activeDraftTeams.length === 1 ? '' : 's'}
                    </strong>{' '}
                    will be permanently submitted and <strong>cannot be changed further</strong> unless reopened by the administrator.
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 max-h-40 overflow-y-auto space-y-1.5 text-xs">
                  {activeDraftTeams.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 truncate">{t.name}</span>
                      <span className="font-mono font-bold text-blue-600 shrink-0">
                        {t.evaluation.total_score} / {totalMaxMarks}
                      </span>
                    </div>
                  ))}
                </div>

                {activePendingTeams.length > 0 && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    Note: {activePendingTeams.length} team
                    {activePendingTeams.length === 1 ? ' has' : 's have'} no saved draft yet and will remain pending so you can score them later.
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingAll}
                    onClick={() => setConfirmSubmitAll(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingAll}
                    onClick={handleSubmitAllDrafts}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                  >
                    {isSubmittingAll && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Yes, Submit All Permanently
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Modal before Submit */}
        {confirmSubmitTeam && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="p-6 space-y-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>

                <div className="text-center space-y-1">
                  <h3 className="text-lg font-black text-slate-900">
                    Confirm Official Submission
                  </h3>
                  <p className="text-xs text-slate-500">
                    You are submitting official marks for <strong>{confirmSubmitTeam.name}</strong>.
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2">
                  <div className="flex items-center justify-between font-bold text-slate-700">
                    <span>Total Score to Submit:</span>
                    <span className="text-base text-blue-600 font-black">
                      {calculateLiveTotal(confirmSubmitTeam.id)} / {totalMaxMarks} Marks
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-200 pt-2">
                    Once submitted, marks are locked and cannot be edited unless the competition administrator reopens this evaluation sheet for you.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitTeam(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmitEvaluation(confirmSubmitTeam.id)}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 active:scale-95 transition-all"
                  >
                    Yes, Submit & Lock
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
