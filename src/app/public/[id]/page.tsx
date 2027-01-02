'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Trophy,
  ArrowLeft,
  AlertCircle,
  ShieldCheck,
  Loader2,
  Scale,
} from 'lucide-react';
import { Podium } from '@/components/Podium';
import { ExportButtons } from '@/components/ExportButtons';
import { PrintDocumentHeader, PrintDocumentFooter } from '@/components/PrintHeaderFooter';

export default function PublicCompetitionLeaderboardPage() {
  const { id } = useParams();
  const competitionId = Number(id);

  const [leaderboard, setLeaderboard] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const res = await fetch(`/api/public/competitions/${competitionId}/leaderboard`);
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Failed to load official competition leaderboard');
        }
        const data = await res.json();
        setLeaderboard(data.leaderboard);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLeaderboard();
  }, [competitionId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
        <Loader2 className="w-10 h-10 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-semibold text-slate-700">Loading official competition results...</p>
      </div>
    );
  }

  if (error || !leaderboard) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xl max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Results Not Available</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {error || 'This competition results have not been publicly published yet.'}
          </p>
          <div className="pt-2">
            <Link
              href="/public"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Public Results
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Convert public leaderboard format into summary format for Podium and ExportButtons
  const summaryAdapter: any = {
    competition_id: leaderboard.competition_id,
    competition_name: leaderboard.competition_name,
    event_date: leaderboard.event_date || '',
    venue: leaderboard.venue || '',
    created_by_name: leaderboard.created_by_name || 'Administrator',
    created_by_email: leaderboard.created_by_email || '',
    status: leaderboard.status,
    is_finalized: leaderboard.is_finalized,
    is_results_published: true,
    total_teams: leaderboard.total_teams,
    total_judges: leaderboard.total_judges,
    criteria: leaderboard.criteria || [],
    max_possible_score_per_judge: leaderboard.max_possible_final_score / (leaderboard.total_judges || 1),
    max_possible_final_score: leaderboard.max_possible_final_score,
    is_provisional: leaderboard.is_provisional,
    pending_evaluations_count: 0,
    total_required_evaluations: leaderboard.total_teams * leaderboard.total_judges,
    completion_percentage: 100,
    results: leaderboard.leaderboard.map((team: any) => ({
      team_id: team.rank,
      team_name: team.team_name,
      reg_number: team.reg_number,
      description: team.description || '',
      participation_status: 'active',
      status_reason: '',
      judge_scores: (team.judge_scores || []).map((js: any, idx: number) => ({
        judge_id: idx + 1,
        judge_name: js.judge_name,
        organization: js.organization,
        status: 'submitted',
        total_score: js.total_score,
        feedback: '',
        submitted_at: null,
        criterion_scores: {},
      })),
      gross_score: team.gross_score ?? team.final_score,
      penalty_marks: team.penalty_marks ?? 0,
      penalties: [],
      final_score: team.final_score,
      average_score: team.average_score,
      evaluated_judges_count: team.judge_scores?.length || 0,
      total_judges_count: leaderboard.total_judges,
      is_fully_evaluated: true,
      rank: team.rank,
      is_tied: Boolean(team.is_tied),
    })),
  };

  return (
    <div className="flex-1 bg-slate-50 flex flex-col justify-between">
      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 flex-1 w-full cj-print-doc">
        <div className="mb-4 print:hidden">
          <Link
            href="/public"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Competitions
          </Link>
        </div>

        {/* Official Print Header (Times New Roman + Email Banner Image) */}
        <PrintDocumentHeader
          competitionName={leaderboard.competition_name}
          subtitle={`Official Public Leaderboard (${leaderboard.is_provisional ? 'Provisional' : 'Certified Final'})`}
          adminName={leaderboard.created_by_name}
          adminEmail={leaderboard.created_by_email}
          venue={leaderboard.venue}
          metaLine={[
            leaderboard.event_date ? `Date: ${leaderboard.event_date}` : '',
            leaderboard.venue ? `Venue: ${leaderboard.venue}` : '',
            `Teams: ${leaderboard.total_teams}`,
            `Evaluators: ${leaderboard.total_judges}`,
            `Max Score: ${leaderboard.max_possible_final_score} pts`,
            `Printed: ${new Date().toLocaleString()}`,
          ]
            .filter(Boolean)
            .join('  |  ')}
        />

        {/* Title & Meta */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-8 shadow-xs mb-6 sm:mb-8 print:hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {leaderboard.status}
                </span>
                {leaderboard.is_provisional ? (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                    Provisional Standing
                  </span>
                ) : (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    Certified Final Results
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {leaderboard.competition_name}
              </h1>
              <p className="text-xs text-slate-500">
                Official Multi-Judge Final Rankings • {leaderboard.total_teams} Participating Teams • {leaderboard.total_judges} Evaluators • Max Score: {leaderboard.max_possible_final_score} pts
              </p>
            </div>

            {/* Export Toolbar */}
            <div className="flex items-center gap-2">
              <ExportButtons summary={summaryAdapter} showJudgeBreakdown={true} />
            </div>
          </div>
        </div>

        {/* Podium Display */}
        <Podium
          results={summaryAdapter.results}
          maxScore={leaderboard.max_possible_final_score}
          triggerConfetti={true}
        />

        {/* Public Leaderboard Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden mb-8">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              Final Scoreboard & Team Rankings
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {leaderboard.leaderboard.length} Teams Ranked
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-100/80 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 text-center w-16">Rank</th>
                  <th className="py-3.5 px-4 min-w-[220px]">Team Name & Registration</th>
                  {leaderboard.leaderboard[0]?.judge_scores?.map((js: any, idx: number) => (
                    <th key={idx} className="py-3.5 px-3 text-center min-w-[110px]">
                      <div>Judge {idx + 1}</div>
                      <div className="text-[10px] text-slate-500 font-normal truncate max-w-[100px]" title={js.judge_name}>
                        {js.judge_name}
                      </div>
                    </th>
                  ))}
                  <th className="py-3.5 px-4 text-center min-w-[120px] bg-blue-50/60 text-blue-900">
                    Final Score
                  </th>
                  <th className="py-3.5 px-3 text-center min-w-[90px]">Average</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {leaderboard.leaderboard.map((team: any) => {
                  const isChampion = team.rank === 1;
                  const isTop3 = team.rank <= 3;

                  return (
                    <tr
                      key={team.reg_number}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isChampion ? 'bg-amber-50/30' : isTop3 ? 'bg-slate-50/40' : ''
                      }`}
                    >
                      {/* Rank Badge */}
                      <td className="py-4 px-4 text-center">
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
                          <p className="text-[11px] text-slate-400 truncate max-w-sm mt-1" title={team.description}>
                            {team.description}
                          </p>
                        )}
                      </td>

                      {/* Individual Judge Scores */}
                      {team.judge_scores?.map((js: any, idx: number) => (
                        <td key={idx} className="py-4 px-3 text-center font-semibold text-slate-800">
                          {js.total_score}
                        </td>
                      ))}

                      {/* Final Score */}
                      <td className="py-4 px-4 text-center bg-blue-50/50">
                        <span className="text-lg font-black text-blue-700">
                          {team.final_score}
                        </span>
                        <span className="text-[10px] text-slate-400 block font-normal">
                          / {leaderboard.max_possible_final_score}
                        </span>
                        {Number(team.penalty_marks) > 0 && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full">
                            -{team.penalty_marks} penalty
                          </span>
                        )}
                      </td>

                      {/* Average */}
                      <td className="py-4 px-3 text-center text-xs font-bold text-slate-700">
                        {team.average_score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Rubrics Card */}
        {leaderboard.criteria && leaderboard.criteria.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Scale className="w-4 h-4 text-blue-600" />
              Official Judging Criteria & Weightage
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {leaderboard.criteria.map((c: any, i: number) => (
                <div key={c.id || i} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Criteria #{i + 1}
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
        )}
      </main>

      {/* Official Print Footer (Admin Name & Email) */}
      <PrintDocumentFooter
        adminName={leaderboard.created_by_name}
        adminEmail={leaderboard.created_by_email}
      />

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-8 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Audited & Calculated by COMPETITION JUDGE Evaluation Engine</span>
          </div>
          <p>© 2026 Smart Evaluation System. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
