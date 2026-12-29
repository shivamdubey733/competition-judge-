'use client';

import React, { useMemo, useState } from 'react';
import {
  Ban,
  Edit2,
  Loader2,
  Lock,
  Plus,
  Trash2,
  UserX,
  CheckCircle2,
} from 'lucide-react';

const PENALTY_PRESETS = [
  'Time Limit Exceeded',
  'Late Submission',
  'Rule Violation',
  'Plagiarism / Copying',
  'Missing Deliverable',
  'Custom',
] as const;

interface TeamSummary {
  id: number;
  name: string;
  reg_number: string;
  participation_status?: 'active' | 'absent' | 'disqualified';
  status_reason?: string;
}

interface PenaltyRecord {
  id: number;
  team_id: number;
  team_name?: string;
  reg_number?: string;
  category: string;
  marks: number;
  reason: string;
  created_by_name?: string;
  created_at: string;
}

interface PenaltiesAndStatusTabProps {
  competitionId: number;
  isFinalized: boolean;
  teams: TeamSummary[];
  penalties: PenaltyRecord[];
  resultsData: any;
  onRefresh: () => void;
  onNotify: (msg: { text: string; type: 'success' | 'error' }) => void;
}

export const PenaltiesAndStatusTab: React.FC<PenaltiesAndStatusTabProps> = ({
  competitionId,
  isFinalized,
  teams,
  penalties,
  resultsData,
  onRefresh,
  onNotify,
}) => {
  const [section, setSection] = useState<'penalties' | 'status'>('penalties');

  // Penalty form state
  const [editingPenaltyId, setEditingPenaltyId] = useState<number | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [presetCategory, setPresetCategory] = useState<string>('Time Limit Exceeded');
  const [customCategory, setCustomCategory] = useState<string>('');
  const [marks, setMarks] = useState<string>('5');
  const [reason, setReason] = useState<string>('');
  const [isSubmittingPenalty, setIsSubmittingPenalty] = useState(false);

  // Team status saving state & optional inline note editor
  const [savingStatusTeamId, setSavingStatusTeamId] = useState<number | null>(null);
  const [noteTeamId, setNoteTeamId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');

  const scoreByTeamId = useMemo(() => {
    const map = new Map<number, { gross: number; penalty: number; final: number }>();
    for (const r of resultsData?.results || []) {
      map.set(r.team_id, {
        gross: Number(r.gross_score ?? r.final_score ?? 0),
        penalty: Number(r.penalty_marks ?? 0),
        final: Number(r.final_score ?? 0),
      });
    }
    return map;
  }, [resultsData]);

  const totalMarksDeducted = useMemo(
    () => Number(penalties.reduce((sum, p) => sum + Number(p.marks || 0), 0).toFixed(2)),
    [penalties]
  );
  const absentCount = teams.filter((t) => t.participation_status === 'absent').length;
  const dqCount = teams.filter((t) => t.participation_status === 'disqualified').length;

  const resetPenaltyForm = () => {
    setEditingPenaltyId(null);
    setPresetCategory('Time Limit Exceeded');
    setCustomCategory('');
    setMarks('5');
    setReason('');
  };

  const handleSavePenalty = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCategory =
      presetCategory === 'Custom' ? customCategory.trim() : presetCategory;

    if (!editingPenaltyId && !selectedTeamId) {
      onNotify({ text: 'Please choose a team.', type: 'error' });
      return;
    }
    if (!resolvedCategory) {
      onNotify({ text: 'Please enter a penalty name.', type: 'error' });
      return;
    }
    const numericMarks = Number(marks);
    if (isNaN(numericMarks) || numericMarks <= 0) {
      onNotify({ text: 'Marks must be greater than 0.', type: 'error' });
      return;
    }

    setIsSubmittingPenalty(true);
    try {
      const isEdit = Boolean(editingPenaltyId);
      const res = await fetch(`/api/competitions/${competitionId}/penalties`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? {
                penalty_id: editingPenaltyId,
                category: resolvedCategory,
                marks: numericMarks,
                reason,
              }
            : {
                team_id: Number(selectedTeamId),
                category: resolvedCategory,
                marks: numericMarks,
                reason,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save penalty');

      onNotify({ text: data.message || 'Penalty saved.', type: 'success' });
      resetPenaltyForm();
      onRefresh();
    } catch (err: any) {
      onNotify({ text: err.message, type: 'error' });
    } finally {
      setIsSubmittingPenalty(false);
    }
  };

  const handleEditPenalty = (p: PenaltyRecord) => {
    setEditingPenaltyId(p.id);
    setSelectedTeamId(String(p.team_id));
    if (PENALTY_PRESETS.includes(p.category as any) && p.category !== 'Custom') {
      setPresetCategory(p.category);
      setCustomCategory('');
    } else {
      setPresetCategory('Custom');
      setCustomCategory(p.category);
    }
    setMarks(String(p.marks));
    setReason(p.reason || '');
  };

  const handleDeletePenalty = async (penaltyId: number) => {
    if (!confirm('Remove this penalty?')) return;
    try {
      const res = await fetch(
        `/api/competitions/${competitionId}/penalties?penalty_id=${penaltyId}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove penalty');
      onNotify({ text: 'Penalty removed.', type: 'success' });
      onRefresh();
    } catch (err: any) {
      onNotify({ text: err.message, type: 'error' });
    }
  };

  const handleSetTeamStatus = async (
    teamId: number,
    nextStatus: 'active' | 'absent' | 'disqualified',
    nextReason: string
  ) => {
    setSavingStatusTeamId(teamId);
    try {
      const res = await fetch(`/api/competitions/${competitionId}/teams/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          team_id: teamId,
          participation_status: nextStatus,
          status_reason: nextReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      onNotify({ text: data.message || 'Status updated.', type: 'success' });
      setNoteTeamId(null);
      setNoteDraft('');
      onRefresh();
    } catch (err: any) {
      onNotify({ text: err.message, type: 'error' });
    } finally {
      setSavingStatusTeamId(null);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      {/* Compact Header Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSection('penalties')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              section === 'penalties'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Penalties {penalties.length > 0 && <span className="ml-1 text-rose-600">({penalties.length})</span>}
          </button>
          <button
            type="button"
            onClick={() => setSection('status')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              section === 'status'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Absent / DQ {(absentCount + dqCount) > 0 && <span className="ml-1 text-amber-600">({absentCount + dqCount})</span>}
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
          {section === 'penalties' ? (
            <span>
              Total deducted:{' '}
              <strong className={totalMarksDeducted > 0 ? 'text-rose-600' : 'text-slate-800'}>
                {totalMarksDeducted > 0 ? `-${totalMarksDeducted} pts` : '0 pts'}
              </strong>
            </span>
          ) : (
            <span>
              <strong className="text-slate-700">{absentCount}</strong> absent &middot;{' '}
              <strong className="text-rose-600">{dqCount}</strong> DQ
            </span>
          )}
          {isFinalized && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold">
              <Lock className="w-3 h-3" /> Locked
            </span>
          )}
        </div>
      </div>

      {/* SECTION 1: SIMPLE PENALTIES */}
      {section === 'penalties' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSavePenalty}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                {editingPenaltyId ? 'Edit Penalty' : 'Deduct Marks from a Team'}
              </h3>
              {editingPenaltyId && (
                <button
                  type="button"
                  onClick={resetPenaltyForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* Team */}
              <select
                required
                disabled={isFinalized || Boolean(editingPenaltyId)}
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="sm:col-span-4 px-3 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-semibold disabled:opacity-60"
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.participation_status === 'absent'
                      ? ' (Absent)'
                      : t.participation_status === 'disqualified'
                      ? ' (DQ)'
                      : ''}
                  </option>
                ))}
              </select>

              {/* Reason preset */}
              <select
                disabled={isFinalized}
                value={presetCategory}
                onChange={(e) => setPresetCategory(e.target.value)}
                className="sm:col-span-4 px-3 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium disabled:opacity-60"
              >
                {PENALTY_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>

              {/* Marks input */}
              <div className="sm:col-span-2 relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-rose-600">
                  -
                </span>
                <input
                  type="number"
                  required
                  min="0.5"
                  max="1000"
                  step="0.5"
                  disabled={isFinalized}
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  className="w-full pl-6 pr-2.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white font-black text-rose-700 disabled:opacity-60"
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isFinalized || isSubmittingPenalty || teams.length === 0}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
              >
                {isSubmittingPenalty ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {editingPenaltyId ? 'Save' : 'Apply'}
              </button>
            </div>

            {/* Quick mark chips + optional note in one subtle row */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-1.5 shrink-0">
                {[2, 5, 10].map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={isFinalized}
                    onClick={() => setMarks(String(val))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      Number(marks) === val
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                    } disabled:opacity-50`}
                  >
                    -{val}
                  </button>
                ))}
              </div>

              {presetCategory === 'Custom' && (
                <input
                  type="text"
                  required
                  disabled={isFinalized}
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Custom penalty name..."
                  className="sm:w-48 px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white text-slate-900"
                />
              )}

              <input
                type="text"
                disabled={isFinalized}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Optional note (e.g. 2 min over time)"
                className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-300 text-slate-900"
              />
            </div>
          </form>

          {/* Clean Penalty List */}
          {penalties.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No penalties added yet. Final scores match judge totals.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs overflow-hidden">
              {penalties.map((p) => (
                <div
                  key={p.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm truncate">
                        {p.team_name}
                      </span>
                      <span className="text-xs text-slate-500">&bull; {p.category}</span>
                    </div>
                    {p.reason && (
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">{p.reason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-black">
                      -{p.marks}
                    </span>
                    <button
                      type="button"
                      disabled={isFinalized}
                      onClick={() => handleEditPenalty(p)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-40"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isFinalized}
                      onClick={() => handleDeletePenalty(p.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg disabled:opacity-40"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: ONE-CLICK ABSENT / DQ */}
      {section === 'status' && (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs overflow-hidden">
          {teams.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No teams registered yet.</div>
          ) : (
            teams.map((t) => {
              const status: 'active' | 'absent' | 'disqualified' =
                t.participation_status || 'active';
              const scores = scoreByTeamId.get(t.id) || { gross: 0, penalty: 0, final: 0 };
              const isBusy = savingStatusTeamId === t.id;
              const isEditingNote = noteTeamId === t.id;

              return (
                <div
                  key={t.id}
                  className={`p-4 space-y-2.5 ${
                    status === 'disqualified'
                      ? 'bg-rose-50/40'
                      : status === 'absent'
                      ? 'bg-slate-50/90'
                      : ''
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">{t.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {t.reg_number}
                        </span>
                        {status === 'active' && scores.final > 0 && (
                          <span className="text-[11px] font-bold text-blue-600">
                            {scores.final} pts
                            {scores.penalty > 0 ? ` (-${scores.penalty})` : ''}
                          </span>
                        )}
                      </div>
                      {status !== 'active' && (
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                          <span>{t.status_reason || 'No reason added'}</span>
                          {!isFinalized && !isEditingNote && (
                            <button
                              type="button"
                              onClick={() => {
                                setNoteTeamId(t.id);
                                setNoteDraft(t.status_reason || '');
                              }}
                              className="text-blue-600 font-semibold hover:underline"
                            >
                              {t.status_reason ? 'Edit note' : '+ Add note'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* One-click status pills */}
                    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1 shrink-0 self-start sm:self-auto">
                      <button
                        type="button"
                        disabled={isFinalized || isBusy || status === 'active'}
                        onClick={() => handleSetTeamStatus(t.id, 'active', '')}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                          status === 'active'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white'
                        } disabled:opacity-90`}
                      >
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </button>

                      <button
                        type="button"
                        disabled={isFinalized || isBusy || status === 'absent'}
                        onClick={() =>
                          handleSetTeamStatus(t.id, 'absent', t.status_reason || '')
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                          status === 'absent'
                            ? 'bg-slate-700 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white'
                        } disabled:opacity-90`}
                      >
                        <UserX className="w-3 h-3" /> Absent
                      </button>

                      <button
                        type="button"
                        disabled={isFinalized || isBusy || status === 'disqualified'}
                        onClick={() =>
                          handleSetTeamStatus(t.id, 'disqualified', t.status_reason || '')
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                          status === 'disqualified'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white'
                        } disabled:opacity-90`}
                      >
                        <Ban className="w-3 h-3" /> DQ
                      </button>

                      {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 mx-1" />}
                    </div>
                  </div>

                  {/* Optional inline reason editor */}
                  {isEditingNote && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        autoFocus
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder={
                          status === 'disqualified'
                            ? 'Reason (e.g. Plagiarism / rule violation)'
                            : 'Note (e.g. Did not arrive at check-in)'
                        }
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetTeamStatus(t.id, status, noteDraft)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-blue-600 text-white rounded-lg text-xs font-bold"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNoteTeamId(null);
                          setNoteDraft('');
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
