'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Trophy,
  Scale,
  ShieldCheck,
  Award,
  Users,
  ChevronRight,
  Sparkles,
  ArrowRight,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';

export default function HomePage() {
  const [competitions, setCompetitions] = useState<any[]>([]);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const res = await fetch('/api/competitions');
      const data = await res.json();
      setCompetitions(data.competitions || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSeed = async () => {
    setIsSeeding(true);
    setSeedMessage(null);
    try {
      const res = await fetch('/api/seed', { method: 'POST' });
      const data = await res.json();
      setSeedMessage(data.message || 'Demo data re-seeded successfully!');
      loadData();
    } catch (e: any) {
      setSeedMessage('Failed to seed: ' + e.message);
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 text-white pt-16 pb-20 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-transparent to-transparent pointer-events-none" />

        <div className="max-w-5xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-400/20 text-blue-300 text-xs font-semibold mb-6">
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            Enterprise Multi-Judge Scoring & Evaluation Platform
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
            COMPETITION <span className="text-blue-500">JUDGE</span>
            <span className="block text-2xl sm:text-3xl font-extrabold text-slate-300 mt-2 font-sans">
              Smart Evaluation System
            </span>
          </h1>

          <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Empower colleges, hackathons, and global institutions to conduct unbiased competitions. Independent evaluators submit scores securely with automatic real-time rankings and podium results.
          </p>

          {/* Call to Actions */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-sm shadow-lg shadow-blue-600/30 transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin Dashboard
              <ArrowRight className="w-4 h-4 ml-1" />
            </Link>

            <Link
              href="/judge"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-sm border border-slate-700 shadow-md transition-all hover:-translate-y-0.5"
            >
              <Scale className="w-4 h-4 text-blue-400" />
              Judge Portal
            </Link>

            <Link
              href="/public"
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-white hover:bg-slate-100 text-slate-900 rounded-xl font-bold text-sm shadow-md transition-all hover:-translate-y-0.5"
            >
              <ExternalLink className="w-4 h-4 text-slate-600" />
              Public Results
            </Link>
          </div>

          {/* Quick Demo Credentials Reminder */}
          <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
            <span className="font-semibold text-slate-300">Quick Test Credentials:</span>
            <span className="bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700 font-mono text-slate-300">
              Admin: <b>admin</b> / <b>admin123</b>
            </span>
            <span className="bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700 font-mono text-slate-300">
              Judges: <b>judge_sarah</b>, <b>judge_michael</b>, <b>judge_priya</b> / <b>judge123</b>
            </span>
            <button
              onClick={handleSeed}
              disabled={isSeeding}
              className="text-xs text-blue-400 hover:text-blue-300 underline flex items-center gap-1 font-semibold disabled:opacity-50"
            >
              <RotateCcw className={`w-3 h-3 ${isSeeding ? 'animate-spin' : ''}`} />
              Reset Demo Data
            </button>
          </div>

          {seedMessage && (
            <div className="mt-4 inline-block bg-blue-950/80 border border-blue-500/40 text-blue-300 text-xs px-4 py-2 rounded-xl">
              {seedMessage}
            </div>
          )}
        </div>
      </section>

      {/* Feature Highlights Grid */}
      <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
              <Scale className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">
              Independent Multi-Judge Scoring
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Judges evaluate assigned teams with direct spreadsheet-style marks entry. Scores remain strictly isolated and invisible to peer evaluators during live judging.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <Trophy className="w-5 h-5 text-amber-500" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">
              Automatic Real-Time Leaderboard
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Grand totals aggregate automatically from submitted judges. Standard competition ranking assigns tied ranks accurately, with top-3 visual podium highlights.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-4">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">
              Admin Governance & PDF Export
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Lock and finalize competitions, reopen evaluations for corrections, manage unlimited custom criteria, and export official results in PDF and Excel with 1-click.
            </p>
          </div>
        </div>
      </section>

      {/* Active Competitions Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 w-full">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Live & Featured Competitions
            </h2>
            <p className="text-xs text-slate-500">
              Click on any competition to inspect teams, criteria, and official standings
            </p>
          </div>
          <Link
            href="/admin/competitions"
            className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            View All ({competitions.length})
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {competitions.map((comp) => (
            <div
              key={comp.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition-all hover:border-slate-300 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <StatusBadge status={comp.status} size="sm" />
                  <span className="text-[11px] font-mono font-semibold text-slate-500">
                    {comp.event_date}
                  </span>
                </div>

                <h3 className="font-extrabold text-slate-900 text-base leading-snug line-clamp-1 mb-1">
                  {comp.name}
                </h3>
                <p className="text-xs text-slate-500 line-clamp-2 mb-4 leading-relaxed">
                  {comp.description || 'Official multi-team competitive evaluation tournament.'}
                </p>

                <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-100 text-center mb-4 bg-slate-50/50 rounded-xl">
                  <div>
                    <span className="text-sm font-extrabold text-slate-900 block">
                      {comp.team_count}
                    </span>
                    <span className="text-[10px] text-slate-500 font-semibold uppercase">Teams</span>
                  </div>
                  <div>
                    <span className="text-sm font-extrabold text-slate-900 block">
                      {comp.judge_count}
                    </span>
                    <span className="text-[10px] text-slate-500 font-semibold uppercase">Judges</span>
                  </div>
                  <div>
                    <span className="text-sm font-extrabold text-slate-900 block">
                      {comp.total_max_marks || 100}
                    </span>
                    <span className="text-[10px] text-slate-500 font-semibold uppercase">Max Pts</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Link
                  href={`/results/${comp.id}`}
                  className="flex-1 text-center py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors"
                >
                  View Results
                </Link>

                <Link
                  href={`/admin/competitions/${comp.id}`}
                  className="py-2 px-3 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors"
                  title="Manage Competition"
                >
                  Manage
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
