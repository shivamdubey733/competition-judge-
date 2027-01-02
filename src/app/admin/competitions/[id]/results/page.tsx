'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AdminSidebar } from '@/components/AdminSidebar';
import { StatusBadge } from '@/components/StatusBadge';
import { Podium } from '@/components/Podium';
import { ExportButtons } from '@/components/ExportButtons';
import { PrintDocumentHeader, PrintDocumentFooter } from '@/components/PrintHeaderFooter';
import {
  Trophy,
  ArrowLeft,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Loader2,
  Scale,
} from 'lucide-react';
import { CompetitionResultsSummary } from '@/lib/scoring';

export default function CompetitionResultsPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const router = useRouter();

  const competitionId = Number(id);

  const [summary, setSummary] = useState<CompetitionResultsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Reopen evaluation state
  const [reopenModal, setReopenModal] = useState<{
    isOpen: boolean;
    judgeId: number;
    teamId: number;
    judgeName: string;
    teamName: string;
  } | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const fetchResults = async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`/api/competitions/${competitionId}/results`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to fetch competition results');
      }
      const data = await res.json();
      setSummary(data.summary);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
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
      fetchResults();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, router, competitionId]);

  const handleTogglePublish = async () => {
    if (!summary) return;
    try {
      const newStatus = !summary.is_results_published;
      const res = await fetch(`/api/competitions/${competitionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_results_published: newStatus }),
      });

      if (!res.ok) throw new Error('Failed to update publishing status');

      setMessage({
        text: `Results are now ${newStatus ? 'Published to the Public Results Page' : 'Unpublished (Private)'}.`,
        type: 'success',
      });
      fetchResults();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleToggleFinalize = async () => {
    if (!summary) return;
    const actionText = summary.is_finalized ? 'Unlock and Unfinalize' : 'Finalize & Lock';
    if (!confirm(`Are you sure you want to ${actionText} this competition? When finalized, judges cannot submit or modify scores.`)) {
      return;
    }

    try {
      const newFinalized = !summary.is_finalized;
      const res = await fetch(`/api/competitions/${competitionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_finalized: newFinalized }),
      });

      if (!res.ok) throw new Error('Failed to update finalization status');

      setMessage({
        text: `Competition is now ${newFinalized ? 'Finalized and Locked' : 'Unlocked for further evaluations'}.`,
        type: 'success',
      });
      fetchResults();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleConfirmReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenModal) return;

    try {
      const res = await fetch(`/api/competitions/${competitionId}/reopen-evaluation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judge_id: reopenModal.judgeId,
          team_id: reopenModal.teamId,
          reason: reopenReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reopen evaluation');

      setMessage({
        text: `Evaluation by ${reopenModal.judgeName} for ${reopenModal.teamName} has been reopened as draft.`,
        type: 'success',
      });
      setReopenModal(null);
      setReopenReason('');
      fetchResults();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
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

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-x-hidden cj-print-doc">
        {/* Navigation Breadcrumb */}
        <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link
            href={`/admin/competitions/${competitionId}`}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Competition Hub
          </Link>

          {summary?.is_results_published ? (
            <Link
              href={`/public`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              View Public Page
            </Link>
          ) : null}
        </div>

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

        {summary && (
          <>
            {/* Official Print Header (Times New Roman + Email Banner Image) */}
            <PrintDocumentHeader
              competitionName={summary.competition_name}
              subtitle={`Official Results & Leaderboard (${summary.is_provisional ? 'Provisional' : 'Final'})`}
              adminName={summary.created_by_name}
              adminEmail={summary.created_by_email}
              venue={summary.venue}
              metaLine={[
                summary.event_date ? `Date: ${summary.event_date}` : '',
                summary.venue ? `Venue: ${summary.venue}` : '',
                `Teams: ${summary.total_teams}`,
                `Judges: ${summary.total_judges}`,
                `Max Score: ${summary.max_possible_final_score} pts`,
                `Printed: ${new Date().toLocaleString()}`,
              ]
                .filter(Boolean)
                .join('  |  ')}
            />

            {/* Top Results Header Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs mb-8 print:hidden">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <StatusBadge status={summary.status} />
                    {summary.is_provisional ? (
                      <span className="text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                        PROVISIONAL RESULTS ({summary.completion_percentage}% completed)
                      </span>
                    ) : (
                      <span className="text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        OFFICIAL FINAL RESULTS (100% evaluated)
                      </span>
                    )}

                    {summary.is_results_published ? (
                      <span className="text-xs font-bold bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full">
                        Publicly Visible
                      </span>
                    ) : (
                      <span className="text-xs font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full">
                        Internal Only
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    {summary.competition_name}
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Multi-Judge Evaluation Scorecard • {summary.total_teams} Participating Teams • {summary.total_judges} Evaluators • Max Score: {summary.max_possible_final_score} pts
                  </p>
                </div>

                {/* Admin Actions Toolbar */}
                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons summary={summary} showJudgeBreakdown={true} />

                  <button
                    onClick={handleTogglePublish}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      summary.is_results_published
                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    }`}
                  >
                    {summary.is_results_published ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Unpublish Results
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Publish Results to Public
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleToggleFinalize}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      summary.is_finalized
                        ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                        : 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
                    }`}
                  >
                    {summary.is_finalized ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Unlock Scores
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Finalize & Lock Competition
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Provisional Notice */}
              {summary.is_provisional && (
                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    <strong>Evaluation in progress:</strong> {summary.pending_evaluations_count} out of{' '}
                    {summary.total_required_evaluations} total required evaluations are still pending. Current rankings are provisional and will automatically recalculate as judges submit scores.
                  </p>
                </div>
              )}
            </div>

            {/* Podium Display Section */}
            <Podium
              results={summary.results}
              maxScore={summary.max_possible_final_score}
              triggerConfetti={!summary.is_provisional}
            />

            {/* Official Leaderboard Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden mb-8">
              <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    Official Competition Leaderboard
                  </h2>
                  <p className="text-xs text-slate-500">
                    Calculated by summing all independent judge scores. Tied scores are assigned equal ranks.
                  </p>
                </div>

                <div className="text-xs font-semibold text-slate-500">
                  Total Teams: {summary.results.length}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-700">
                  <thead className="bg-slate-100/80 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3.5 px-4 text-center w-16">Rank</th>
                      <th className="py-3.5 px-4 min-w-[200px]">Team Name & Reg #</th>
                      {/* Individual Judge Columns */}
                      {summary.results[0]?.judge_scores.map((js, idx) => (
                        <th key={js.judge_id} className="py-3.5 px-3 text-center min-w-[120px]">
                          <div>Judge {idx + 1}</div>
                          <div className="text-[10px] text-slate-500 font-normal truncate max-w-[110px]" title={js.judge_name}>
                            {js.judge_name}
                          </div>
                        </th>
                      ))}
                      <th className="py-3.5 px-3 text-center min-w-[90px]">Penalty</th>
                      <th className="py-3.5 px-4 text-center min-w-[120px] bg-blue-50/60 text-blue-900">
                        Final Score
                      </th>
                      <th className="py-3.5 px-3 text-center min-w-[100px]">Average</th>
                      <th className="py-3.5 px-4 text-center min-w-[130px]">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {summary.results.map((team) => {
                      const pStatus = team.participation_status || 'active';
                      const isInactive = pStatus !== 'active';
                      const isChampion = !isInactive && team.rank === 1 && !summary.is_provisional;
                      const isTop3 = !isInactive && team.rank <= 3 && !summary.is_provisional;

                      return (
                        <tr
                          key={team.team_id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            pStatus === 'disqualified'
                              ? 'bg-rose-50/40'
                              : pStatus === 'absent'
                              ? 'bg-slate-100/60 opacity-80'
                              : isChampion
                              ? 'bg-amber-50/30 font-medium'
                              : isTop3
                              ? 'bg-slate-50/40'
                              : ''
                          }`}
                        >
                          {/* Rank Badge */}
                          <td className="py-4 px-4 text-center">
                            {isInactive ? (
                              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full font-black text-xs bg-slate-200 text-slate-500">
                                —
                              </span>
                            ) : (
                              <>
                                <span
                                  className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-black text-xs ${
                                    team.rank === 1
                                      ? 'bg-amber-400 text-slate-950 shadow-sm ring-2 ring-amber-300'
                                      : team.rank === 2
                                      ? 'bg-slate-300 text-slate-900 shadow-xs'
                                      : team.rank === 3
                                      ? 'bg-amber-700 text-white shadow-xs'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {team.rank}
                                </span>
                                {team.is_tied && (
                                  <span className="block text-[10px] text-amber-600 font-bold uppercase mt-0.5">
                                    Tie
                                  </span>
                                )}
                              </>
                            )}
                          </td>

                          {/* Team Name */}
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">
                                {team.team_name}
                              </span>
                              {isChampion && (
                                <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded w-fit mt-0.5">
                              {team.reg_number}
                            </div>
                            {team.description && (
                              <p className="text-[11px] text-slate-400 truncate max-w-xs mt-1" title={team.description}>
                                {team.description}
                              </p>
                            )}
                          </td>

                          {/* Individual Judge Scores */}
                          {team.judge_scores.map((js) => {
                            const isSubmitted = js.status === 'submitted';
                            const isDraft = js.status === 'draft';

                            return (
                              <td key={js.judge_id} className="py-4 px-3 text-center">
                                {isSubmitted ? (
                                  <div className="group relative inline-block">
                                    <span className="font-bold text-slate-900 text-sm">
                                      {js.total_score}
                                    </span>
                                    <div className="text-[10px] text-emerald-600 font-semibold">
                                      Submitted
                                    </div>
                                    {/* Quick Reopen Action */}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReopenModal({
                                          isOpen: true,
                                          judgeId: js.judge_id,
                                          teamId: team.team_id,
                                          judgeName: js.judge_name,
                                          teamName: team.team_name,
                                        })
                                      }
                                      className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-amber-600 hover:underline block mx-auto mt-0.5"
                                      title="Reopen evaluation for this judge"
                                    >
                                      Reopen
                                    </button>
                                  </div>
                                ) : isDraft ? (
                                  <div>
                                    <span className="font-medium text-amber-600 text-xs italic">
                                      {js.total_score} (draft)
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-xs text-slate-400 italic">Pending</span>
                                )}
                              </td>
                            );
                          })}

                          {/* Penalty */}
                          <td className="py-4 px-3 text-center">
                            {team.penalty_marks > 0 ? (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-black"
                                title={(team.penalties || [])
                                  .map((p) => `-${p.marks} ${p.category}${p.reason ? ` (${p.reason})` : ''}`)
                                  .join('\n')}
                              >
                                -{team.penalty_marks}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-300">—</span>
                            )}
                          </td>

                          {/* Final Score */}
                          <td className="py-4 px-4 text-center bg-blue-50/50">
                            {isInactive ? (
                              <span className="text-xs font-bold text-slate-400">—</span>
                            ) : (
                              <>
                                <span className="text-lg font-black text-blue-700">
                                  {team.final_score}
                                </span>
                                <span className="text-[10px] text-slate-400 block font-normal">
                                  {team.penalty_marks > 0
                                    ? `Gross ${team.gross_score} / ${summary.max_possible_final_score}`
                                    : `/ ${summary.max_possible_final_score}`}
                                </span>
                              </>
                            )}
                          </td>

                          {/* Average Score */}
                          <td className="py-4 px-3 text-center text-xs font-bold text-slate-700">
                            {isInactive ? '—' : team.average_score}
                          </td>

                          {/* Status */}
                          <td className="py-4 px-4 text-center">
                            {pStatus === 'disqualified' ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                  Disqualified
                                </span>
                                {team.status_reason && (
                                  <span className="block text-[10px] text-rose-600 mt-0.5 max-w-[140px] mx-auto truncate" title={team.status_reason}>
                                    {team.status_reason}
                                  </span>
                                )}
                              </div>
                            ) : pStatus === 'absent' ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-600 border border-slate-300">
                                  Absent
                                </span>
                                {team.status_reason && (
                                  <span className="block text-[10px] text-slate-500 mt-0.5 max-w-[140px] mx-auto truncate" title={team.status_reason}>
                                    {team.status_reason}
                                  </span>
                                )}
                              </div>
                            ) : team.is_fully_evaluated ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Completed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                {team.evaluated_judges_count}/{team.total_judges_count} Judges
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

            {/* Judging Rubrics Overview */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Scale className="w-4 h-4 text-blue-600" />
                Evaluation Rubrics & Maximum Marks Breakdown
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {summary.criteria.map((c, i) => (
                  <div key={c.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Criterion {i + 1}
                    </span>
                    <strong className="text-xs text-slate-800 block mt-1 truncate" title={c.name}>
                      {c.name}
                    </strong>
                    <span className="text-sm font-black text-blue-600 block mt-1">
                      {c.max_marks} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {/* Official Print Footer (Admin Name & Email) */}
            <PrintDocumentFooter
              adminName={summary.created_by_name}
              adminEmail={summary.created_by_email}
            />
          </>
        )}

        {/* Modal: Reopen Evaluation */}
        {reopenModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2 text-amber-700">
                  <RotateCcw className="w-5 h-5" />
                  <h2 className="font-bold text-slate-900 text-base">Reopen Evaluation Sheet</h2>
                </div>
                <button
                  onClick={() => setReopenModal(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleConfirmReopen} className="p-6 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  You are unlocking the submitted evaluation by <strong>{reopenModal.judgeName}</strong> for team <strong>{reopenModal.teamName}</strong>. The evaluation will convert back to draft status so the judge can update their scores.
                </p>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Reason for Reopening (Logged in Audit Trail)
                  </label>
                  <textarea
                    rows={2}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="e.g. Judge requested score revision after demo Q&A..."
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReopenModal(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Reopen Evaluation
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
