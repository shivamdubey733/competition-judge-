'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Trophy,
  Award,
  Search,
  Calendar,
  MapPin,
  ArrowRight,
  ShieldCheck,
  Users,
  Loader2,
  ExternalLink,
  Sparkles,
} from 'lucide-react';

interface PublicCompetition {
  id: number;
  name: string;
  description: string;
  event_date: string;
  venue: string;
  status: string;
  total_teams: number;
  winner_team: string | null;
  winner_score: number | null;
}

export default function PublicCompetitionsPage() {
  const [competitions, setCompetitions] = useState<PublicCompetition[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchPublicCompetitions = async () => {
      try {
        setIsLoading(true);
        const res = await fetch('/api/public/competitions');
        if (res.ok) {
          const data = await res.json();
          setCompetitions(data.competitions || []);
        }
      } catch (err) {
        console.error('Failed to load public competitions:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPublicCompetitions();
  }, []);

  const filtered = competitions.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.description && c.description.toLowerCase().includes(q)) ||
      (c.venue && c.venue.toLowerCase().includes(q)) ||
      (c.winner_team && c.winner_team.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Top Navbar */}
      <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-black text-base tracking-tight block">COMPETITION JUDGE</span>
              <span className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider block">
                Public Results Portal
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-xs font-bold text-slate-300 hover:text-white px-3.5 py-2 rounded-xl hover:bg-slate-800 transition-colors"
            >
              Organizer & Judge Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="bg-gradient-to-b from-slate-900 via-slate-900 to-slate-850 text-white py-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
        <div className="max-w-4xl mx-auto text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-400 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            Official Verified Leaderboards
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            Competition Results & Rankings
          </h1>
          <p className="text-slate-400 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            Explore verified competition leaderboards, multi-judge score aggregations, and winning team showcases conducted on the Smart Evaluation System.
          </p>

          {/* Search Box */}
          <div className="pt-4 max-w-lg mx-auto">
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search competitions, venues, or winning teams..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 text-sm bg-slate-800/90 border border-slate-700 rounded-2xl text-white placeholder-slate-400 focus:outline-hidden focus:border-blue-500 shadow-xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-1 w-full">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Published Competitions</h2>
            <p className="text-xs text-slate-500">Official finalized results released for public viewing</p>
          </div>
          <div className="text-xs font-bold text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-xs">
            {filtered.length} Competitions Available
          </div>
        </div>

        {isLoading ? (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-600">Loading published competition results...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-16 text-center shadow-xs max-w-md mx-auto">
            <Trophy className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-slate-800 mb-1">No Published Results Found</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {searchQuery
                ? 'No competitions match your search query. Try clearing the filter.'
                : 'Competition organizers will publish results here once judging sessions conclude.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((comp) => (
              <div
                key={comp.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs hover:shadow-lg transition-all flex flex-col justify-between overflow-hidden group"
              >
                <div className="p-6">
                  {/* Status Badge */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {comp.status}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {comp.total_teams} Teams
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug mb-2">
                    {comp.name}
                  </h3>

                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
                    {comp.description || 'Official multi-criteria evaluated championship.'}
                  </p>

                  <div className="space-y-1.5 py-3 border-y border-slate-100 text-xs text-slate-600 mb-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{comp.event_date}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span className="truncate">{comp.venue}</span>
                    </div>
                  </div>

                  {/* Winner Pill */}
                  {comp.winner_team ? (
                    <div className="p-3 bg-gradient-to-r from-amber-50 to-amber-100/60 border border-amber-200 rounded-xl flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
                        <Trophy className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
                          Champion
                        </span>
                        <strong className="text-xs text-slate-900 font-bold block truncate">
                          {comp.winner_team}
                        </strong>
                      </div>
                      {comp.winner_score && (
                        <span className="ml-auto text-xs font-black text-amber-900 bg-white/80 px-2 py-0.5 rounded">
                          {comp.winner_score} pts
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                      Official Scores Aggregated
                    </div>
                  )}
                </div>

                <div className="p-4 bg-slate-50 border-t border-slate-200">
                  <Link
                    href={`/public/${comp.id}`}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                  >
                    <span>View Official Leaderboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-8 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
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
