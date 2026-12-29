'use client';

import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Award, Medal, Sparkles } from 'lucide-react';
import { TeamResult } from '@/lib/scoring';

interface PodiumProps {
  results: TeamResult[];
  maxScore: number;
  triggerConfetti?: boolean;
}

export const Podium: React.FC<PodiumProps> = ({ results, maxScore, triggerConfetti = true }) => {
  useEffect(() => {
    if (triggerConfetti && results.length > 0) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#2563eb', '#f59e0b', '#10b981', '#6366f1'],
        });
      } catch {
        // confetti fallback
      }
    }
  }, [triggerConfetti, results]);

  const rankedTeams = (results || []).filter(
    (r) => (r.participation_status || 'active') === 'active' && r.rank > 0
  );
  if (rankedTeams.length === 0) return null;

  const firstPlace = rankedTeams[0];
  const secondPlace = rankedTeams.length > 1 ? rankedTeams[1] : null;
  const thirdPlace = rankedTeams.length > 2 ? rankedTeams[2] : null;

  return (
    <div className="bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 rounded-2xl p-6 sm:p-8 text-white shadow-xl border border-slate-800 my-6">
      <div className="text-center max-w-md mx-auto mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-bold mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          Official Winners Podium
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Top Performing Teams
        </h2>
        <p className="text-slate-400 text-xs mt-1">
          Based on independent multi-judge scoring matrix
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end max-w-4xl mx-auto pt-4">
        {/* 2nd Place: Silver */}
        {secondPlace ? (
          <div className="order-2 md:order-1 flex flex-col items-center">
            <div className="w-full bg-slate-800/80 backdrop-blur border border-slate-700/80 rounded-2xl p-5 text-center relative hover:border-slate-500 transition-all shadow-lg hover:-translate-y-1">
              <div className="w-12 h-12 rounded-full bg-slate-700 text-slate-200 border-2 border-slate-400 flex items-center justify-center mx-auto -mt-10 mb-3 shadow-md font-extrabold text-lg">
                <Medal className="w-6 h-6 text-slate-300" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Rank {secondPlace.rank} • Silver
              </span>
              <h3 className="text-lg font-bold text-white mt-1 truncate" title={secondPlace.team_name}>
                {secondPlace.team_name}
              </h3>
              <p className="text-xs text-slate-400 font-mono mt-0.5">{secondPlace.reg_number}</p>

              <div className="mt-4 pt-3 border-t border-slate-700/60">
                <div className="text-2xl font-black text-slate-100">
                  {secondPlace.final_score}
                </div>
                <div className="text-[11px] text-slate-400">
                  {maxScore ? `out of ${maxScore} pts` : 'Total Score'}
                </div>
              </div>
            </div>
            <div className="hidden md:block w-full h-16 bg-slate-800/50 rounded-b-xl border-t border-slate-700 mt-2 flex items-center justify-center font-bold text-slate-500">
              #2
            </div>
          </div>
        ) : (
          <div className="order-2 md:order-1" />
        )}

        {/* 1st Place: Gold (Elevated) */}
        {firstPlace && (
          <div className="order-1 md:order-2 flex flex-col items-center -mt-4 md:-mt-8">
            <div className="w-full bg-gradient-to-b from-amber-500/20 via-slate-800 to-slate-800 border-2 border-amber-400/80 rounded-2xl p-6 text-center relative shadow-2xl hover:border-amber-300 transition-all hover:-translate-y-1">
              <div className="w-16 h-16 rounded-full bg-amber-400 text-slate-950 border-4 border-amber-300 flex items-center justify-center mx-auto -mt-12 mb-3 shadow-xl font-extrabold">
                <Trophy className="w-8 h-8 text-slate-950" />
              </div>
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[11px] font-black uppercase tracking-wider">
                CHAMPION • 1ST PLACE
              </span>
              <h3 className="text-xl font-extrabold text-white mt-2 truncate" title={firstPlace.team_name}>
                {firstPlace.team_name}
              </h3>
              <p className="text-xs text-amber-200/70 font-mono mt-0.5">{firstPlace.reg_number}</p>

              <div className="mt-4 pt-3 border-t border-amber-400/20">
                <div className="text-3xl font-black text-amber-300">
                  {firstPlace.final_score}
                </div>
                <div className="text-[11px] text-amber-200/60 font-medium">
                  {maxScore ? `out of ${maxScore} pts` : 'Grand Total'}
                </div>
              </div>
            </div>
            <div className="hidden md:block w-full h-24 bg-amber-500/10 rounded-b-xl border-t border-amber-500/30 mt-2 flex items-center justify-center font-extrabold text-amber-400 text-xl">
              #1
            </div>
          </div>
        )}

        {/* 3rd Place: Bronze */}
        {thirdPlace ? (
          <div className="order-3 flex flex-col items-center">
            <div className="w-full bg-slate-800/80 backdrop-blur border border-amber-700/40 rounded-2xl p-5 text-center relative hover:border-amber-600 transition-all shadow-lg hover:-translate-y-1">
              <div className="w-12 h-12 rounded-full bg-amber-900/60 text-amber-300 border-2 border-amber-600 flex items-center justify-center mx-auto -mt-10 mb-3 shadow-md font-extrabold text-lg">
                <Award className="w-6 h-6 text-amber-400" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400/80">
                Rank {thirdPlace.rank} • Bronze
              </span>
              <h3 className="text-lg font-bold text-white mt-1 truncate" title={thirdPlace.team_name}>
                {thirdPlace.team_name}
              </h3>
              <p className="text-xs text-slate-400 font-mono mt-0.5">{thirdPlace.reg_number}</p>

              <div className="mt-4 pt-3 border-t border-slate-700/60">
                <div className="text-2xl font-black text-slate-100">
                  {thirdPlace.final_score}
                </div>
                <div className="text-[11px] text-slate-400">
                  {maxScore ? `out of ${maxScore} pts` : 'Total Score'}
                </div>
              </div>
            </div>
            <div className="hidden md:block w-full h-12 bg-slate-800/50 rounded-b-xl border-t border-slate-700 mt-2 flex items-center justify-center font-bold text-slate-500">
              #3
            </div>
          </div>
        ) : (
          <div className="order-3" />
        )}
      </div>
    </div>
  );
};
