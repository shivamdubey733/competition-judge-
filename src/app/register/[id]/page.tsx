'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { StatusBadge } from '@/components/StatusBadge';
import {
  Calendar,
  MapPin,
  Users2,
  PlusCircle,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Copy,
  Check,
  Trophy,
  ArrowLeft,
} from 'lucide-react';

interface PublicCompetitionInfo {
  id: number;
  name: string;
  description: string;
  event_date: string;
  venue: string;
  status: string;
  max_teams: number;
  max_members_per_team?: number;
  current_teams: number;
  is_registration_open: boolean;
  spots_left: number | null;
  can_register: boolean;
  reason: string | null;
}

interface MemberRow {
  name: string;
  role: string;
  email: string;
  phone: string;
}

export default function PublicTeamRegisterPage() {
  const { id } = useParams();
  const competitionId = Number(id);

  const [competition, setCompetition] = useState<PublicCompetitionInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [teamName, setTeamName] = useState('');
  const [college, setCollege] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [members, setMembers] = useState<MemberRow[]>([
    { name: '', role: 'Team Lead', email: '', phone: '' },
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    reg_number: string;
    team_name: string;
    members_count: number;
    competition_name: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchInfo = async () => {
    try {
      setIsLoading(true);
      setLoadError(null);
      const res = await fetch(`/api/public/competitions/${competitionId}/register`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Competition not found');
      setCompetition(data.competition);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load registration page');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (competitionId) fetchInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competitionId]);

  const updateMember = (idx: number, field: keyof MemberRow, value: string) => {
    setMembers((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const maxMembers =
    competition?.max_members_per_team && competition.max_members_per_team > 0
      ? competition.max_members_per_team
      : 15;

  const addMember = () => {
    if (members.length >= maxMembers) return;
    setMembers((prev) => [...prev, { name: '', role: 'Member', email: '', phone: '' }]);
  };

  const removeMember = (idx: number) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/public/competitions/${competitionId}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          team_name: teamName,
          college,
          contact_email: contactEmail,
          description,
          website,
          members,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to register team');

      setConfirmation({
        reg_number: data.reg_number,
        team_name: data.team_name,
        members_count: data.members_count,
        competition_name: data.competition_name,
      });
    } catch (err: any) {
      setSubmitError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRegId = () => {
    if (!confirmation) return;
    navigator.clipboard.writeText(confirmation.reg_number);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegisterAnother = () => {
    setConfirmation(null);
    setTeamName('');
    setCollege('');
    setContactEmail('');
    setDescription('');
    setMembers([{ name: '', role: 'Team Lead', email: '', phone: '' }]);
    setSubmitError(null);
    fetchInfo();
  };

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-slate-50 p-6">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Loading Registration Form...
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !competition) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full text-center shadow-sm">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-lg font-black text-slate-900 mb-1">Registration Link Unavailable</h1>
          <p className="text-sm text-slate-500 mb-5">
            {loadError || 'This competition could not be found.'}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 py-6 sm:py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Competition Header Card */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-7 shadow-lg border border-slate-800">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
              <Trophy className="w-3.5 h-3.5" /> Team Registration
            </span>
            <StatusBadge status={competition.status} size="sm" />
          </div>

          <h1 className="text-xl sm:text-2xl font-black tracking-tight mb-2">
            {competition.name}
          </h1>
          {competition.description && (
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
              {competition.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300 pt-3 border-t border-slate-800">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-400" />
              {competition.event_date}
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-blue-400" />
              {competition.venue}
            </span>
            <span className="flex items-center gap-1.5">
              <Users2 className="w-3.5 h-3.5 text-emerald-400" />
              {competition.max_teams > 0
                ? `${competition.current_teams} / ${competition.max_teams} teams registered`
                : `${competition.current_teams} teams registered`}
            </span>
            {competition.max_members_per_team && competition.max_members_per_team > 0 ? (
              <span className="flex items-center gap-1.5 text-blue-300 font-semibold">
                Max {competition.max_members_per_team} member{competition.max_members_per_team === 1 ? '' : 's'} / team
              </span>
            ) : null}
          </div>
        </div>

        {/* Confirmation Screen */}
        {confirmation ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 sm:p-8 shadow-sm text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-200">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-black text-slate-900 mb-1">Registration Confirmed!</h2>
            <p className="text-sm text-slate-500 mb-6">
              Take a screenshot or save your Registration ID below for check-in on event day.
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 max-w-sm mx-auto mb-6 space-y-3 text-left">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Registration ID
                  </span>
                  <span className="text-2xl font-mono font-black text-blue-600">
                    {confirmation.reg_number}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRegId}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-bold text-slate-700"
                >
                  {copied ? (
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

              <div className="text-xs space-y-1.5 text-slate-700">
                <p>
                  <strong className="text-slate-900">Team:</strong> {confirmation.team_name}
                </p>
                <p>
                  <strong className="text-slate-900">Members Registered:</strong>{' '}
                  {confirmation.members_count}
                </p>
                <p>
                  <strong className="text-slate-900">Event:</strong> {confirmation.competition_name}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRegisterAnother}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors"
              >
                Register Another Team
              </button>
              <Link
                href="/public"
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors"
              >
                View Public Results
              </Link>
            </div>
          </div>
        ) : !competition.can_register ? (
          /* Registration Closed / Full */
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3 border border-amber-200">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black text-slate-900 mb-1">Registration Closed</h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              {competition.reason}
            </p>
          </div>
        ) : (
          /* Registration Form */
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5"
          >
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Register Your Team</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Fill in your team details and all participating members below.
                {competition.spots_left !== null && (
                  <span className="ml-1 font-bold text-emerald-700">
                    ({competition.spots_left} spot{competition.spots_left === 1 ? '' : 's'} left)
                  </span>
                )}
              </p>
            </div>

            {submitError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Honeypot anti-spam field */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Team Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Team Quantum"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Contact Email *
                </label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="teamlead@college.edu"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                College / Institution Name *
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="e.g. St. Xavier's College, Mumbai"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Project / Entry Description <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe your project, idea, or topic..."
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900"
              />
            </div>

            {/* Members Section */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Team Members * ({members.length} / {maxMembers})
                  </label>
                  <p className="text-[11px] text-slate-500">
                    {members.length >= maxMembers
                      ? `Maximum limit of ${maxMembers} member${maxMembers === 1 ? '' : 's'} per team reached.`
                      : `You can add up to ${maxMembers} member${maxMembers === 1 ? '' : 's'} per team.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addMember}
                  disabled={members.length >= maxMembers}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  {members.length >= maxMembers ? 'Limit Reached' : 'Add Member'}
                </button>
              </div>

              <div className="space-y-3">
                {members.map((m, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Member #{idx + 1}
                      </span>
                      {members.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeMember(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition-colors"
                          title="Remove member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Full Name *"
                        value={m.name}
                        onChange={(e) => updateMember(idx, 'name', e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 font-medium"
                      />
                      <input
                        type="text"
                        placeholder="Role (e.g. Team Lead, Developer)"
                        value={m.role}
                        onChange={(e) => updateMember(idx, 'role', e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                      <input
                        type="email"
                        placeholder="Email (optional)"
                        value={m.email}
                        onChange={(e) => updateMember(idx, 'email', e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                      <input
                        type="tel"
                        placeholder="Phone (optional)"
                        value={m.phone}
                        onChange={(e) => updateMember(idx, 'phone', e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Team Registration
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-[11px] text-slate-400">
          Powered by <strong className="text-slate-600">COMPETITION JUDGE</strong> – Smart Evaluation System
        </p>
      </div>
    </div>
  );
}
