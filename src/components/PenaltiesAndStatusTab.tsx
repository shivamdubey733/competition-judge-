'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Clock,
  Edit2,
  Loader2,
  Lock,
  PlusCircle,
  RotateCcw,
  Trash2,
  UserX,
} from 'lucide-react';

const PENALTY_PRESETS = [
  'Time Limit Exceeded',
  'Late Submission',
  'Rule Violation',
  'Plagiarism / Copying',
  'Missing Deliverable',
  'Custom Reason',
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
  // Penalty form state (defaults to "Time Limit Exceeded")
  const [editingPenaltyId, setEditingPenaltyId] = useState<number | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [presetCategory, setPresetCategory] = useState<string>('Time Limit Exceeded');
  const [customCategory, setCustomCategory] = useState<string>('');
  const [marks, setMarks] = useState<string>('5');
  const [reason, setReason] = useState<string>('');
  const [isSubmittingPenalty, setIsSubmittingPenalty] = useState(false);
  const [filterTeamId, setFilterTeamId] = useState<string>('ALL');

  // Team status editing state
  const [statusEdits, setStatusEdits] = useState<
    Record<number, { status: 'active' | 'absent' | 'disqualified'; reason: string }>
  >({});
  const [savingStatusTeamId, setSavingStatusTeamId] = useState<number | null>(null);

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

  const filteredPenalties = useMemo(() => {
    if (filterTeamId === 'ALL') return penalties;
    return penalties.filter((p) => String(p.team_id) === filterTeamId);
  }, [penalties, filterTeamId]);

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
      presetCategory === 'Custom Reason' ? customCategory.trim() : presetCategory;

    if (!editingPenaltyId && !selectedTeamId) {
      onNotify({ text: 'Please select a team first.', type: 'error' });
      return;
    }
    if (!resolvedCategory) {
      onNotify({ text: 'Please enter a penalty reason/type.', type: 'error' });
      return;
    }
    const numericMarks = Number(marks);
    if (isNaN(numericMarks) || numericMarks <= 0) {
      onNotify({ text: 'Marks to deduct must be greater than 0.', type: 'error' });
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

      onNotify({ text: data.message || 'Penalty saved successfully.', type: 'success' });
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
    if (PENALTY_PRESETS.includes(p.category as any) && p.category !== 'Custom Reason') {
      setPresetCategory(p.category);
      setCustomCategory('');
    } else {
      setPresetCategory('Custom Reason');
      setCustomCategory(p.category);
    }
    setMarks(String(p.marks));
    setReason(p.reason || '');
  };

  const handleDeletePenalty = async (penaltyId: number) => {
    if (!confirm('Remove this penalty deduction? The team score will automatically recalculate.')) {
      return;
    }
    try {
      const res = await fetch(
        `/api/competitions/${competitionId}/penalties?penalty_id=${penaltyId}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete penalty');
      onNotify({ text: 'Penalty removed. Rankings recalculated.', type: 'success' });
      onRefresh();
    } catch (err: any) {
      onNotify({ text: err.message, type: 'error' });
    }
  };

  const handleSaveTeamStatus = async (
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
      if (!res.ok) throw new Error(data.error || 'Failed to update team status');

      onNotify({ text: data.message || 'Team status updated.', type: 'success' });
      setStatusEdits((prev) => {
        const copy = { ...prev };
        delete copy[teamId];
        return copy;
      });
      onRefresh();
    } catch (err: any) {
      onNotify({ text: err.message, type: 'error' });
    } finally {
      setSavingStatusTeamId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Locked Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Penalties, Absent &amp; Disqualified Teams
          </h2>
          <p className="text-xs text-slate-500">
            Apply multiple negative deductions per team (scores never go below 0) or mark teams as Absent / Disqualified.
          </p>
        </div>
        {isFinalized && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0">
            <Lock className="w-3.5 h-3.5" /> Locked (Unlock to Edit)
          </span>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Penalties Applied
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{penalties.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
            Total Marks Deducted
          </p>
          <p className="text-2xl font-black text-rose-600 mt-1">
            {totalMarksDeducted > 0 ? `-${totalMarksDeducted}` : '0'}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Absent / No-Show
          </p>
          <p className="text-2xl font-black text-slate-700 mt-1">{absentCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
            Disqualified (DQ)
          </p>
          <p className="text-2xl font-black text-amber-700 mt-1">{dqCount}</p>
        </div>
      </div>

      {/* Section A: Add / Edit Penalty Form */}
      <form
        onSubmit={handleSavePenalty}
        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-rose-600" />
            {editingPenaltyId ? 'Edit Penalty Deduction' : 'Add Negative Marking / Penalty'}
          </h3>
          {editingPenaltyId && (
            <button
              type="button"
              onClick={resetPenaltyForm}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          {/* Team */}
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Team *
            </label>
            <select
              required
              disabled={isFinalized || Boolean(editingPenaltyId)}
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium disabled:opacity-60"
            >
              <option value="">Select a team...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.reg_number})
                  {t.participation_status === 'absent'
                    ? ' [Absent]'
                    : t.participation_status === 'disqualified'
                    ? ' [DQ]'
                    : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Penalty Type (Time Limit Exceeded default) */}
          <div className="md:col-span-4">
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Penalty Type *
            </label>
            <select
              disabled={isFinalized}
              value={presetCategory}
              onChange={(e) => setPresetCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium disabled:opacity-60"
            >
              {PENALTY_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
          </div>

          {/* Marks */}
          <div className="md:col-span-4">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Marks to Deduct *
              </label>
              <div className="flex items-center gap-1">
                {[2, 5, 10].map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={isFinalized}
                    onClick={() => setMarks(String(val))}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                      Number(marks) === val
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    } disabled:opacity-50`}
                  >
                    -{val}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              required
              min="0.5"
              max="1000"
              step="0.5"
              disabled={isFinalized}
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
              placeholder="e.g. 5"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white font-bold text-rose-700 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          {presetCategory === 'Custom Reason' && (
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Custom Penalty Name *
              </label>
              <input
                type="text"
                required
                disabled={isFinalized}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g. Equipment Violation"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
              />
            </div>
          )}

          <div className={presetCategory === 'Custom Reason' ? 'md:col-span-5' : 'md:col-span-9'}>
            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
              Details / Notes <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              disabled={isFinalized}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Exceeded 5-minute pitch limit by 1 min 30 sec"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={isFinalized || isSubmittingPenalty || teams.length === 0}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50"
            >
              {isSubmittingPenalty ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PlusCircle className="w-3.5 h-3.5" />
              )}
              {editingPenaltyId ? 'Update Penalty' : 'Apply Penalty'}
            </button>
          </div>
        </div>
      </form>

      {/* Section B: Itemized Penalties History */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500" />
            Applied Penalties ({filteredPenalties.length})
          </h3>
          {teams.length > 0 && (
            <select
              value={filterTeamId}
              onChange={(e) => setFilterTeamId(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-medium"
            >
              <option value="ALL">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredPenalties.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No penalties applied yet. Select a team above to deduct marks.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Penalty Type</th>
                  <th className="px-4 py-3 text-center">Deduction</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPenalties.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <span className="font-bold text-slate-900 block">{p.team_name}</span>
                      <span className="text-[10px] font-mono text-slate-400">{p.reg_number}</span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{p.category}</td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-black">
                        -{p.marks}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs">{p.reason || '—'}</td>
                    <td className="px-4 py-3 text-[11px] text-slate-400 whitespace-nowrap">
                      {new Date(p.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={isFinalized}
                          onClick={() => handleEditPenalty(p)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-40"
                          title="Edit penalty"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isFinalized}
                          onClick={() => handleDeletePenalty(p.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg disabled:opacity-40"
                          title="Delete penalty"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section C: Team Participation Status (Active / Absent / Disqualified) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Ban className="w-4 h-4 text-amber-600" />
            Team Status &amp; Score Impact (Absent / Disqualified)
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Absent teams are skipped by judges and excluded from pending progress. Disqualified teams keep judge scores for audit but cannot win or rank.
          </p>
        </div>

        {teams.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No teams registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3 text-center">Gross</th>
                  <th className="px-4 py-3 text-center">Penalty</th>
                  <th className="px-4 py-3 text-center">Final Net</th>
                  <th className="px-4 py-3">Participation Status</th>
                  <th className="px-4 py-3">Reason (if Absent / DQ)</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teams.map((t) => {
                  const currentStatus: 'active' | 'absent' | 'disqualified' =
                    t.participation_status || 'active';
                  const edit = statusEdits[t.id] || {
                    status: currentStatus,
                    reason: t.status_reason || '',
                  };
                  const scores = scoreByTeamId.get(t.id) || { gross: 0, penalty: 0, final: 0 };
                  const isDirty =
                    edit.status !== currentStatus || edit.reason !== (t.status_reason || '');

                  return (
                    <tr
                      key={t.id}
                      className={
                        currentStatus === 'disqualified'
                          ? 'bg-rose-50/40'
                          : currentStatus === 'absent'
                          ? 'bg-slate-50/80'
                          : 'hover:bg-slate-50/60'
                      }
                    >
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-900 block">{t.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">{t.reg_number}</span>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700">
                        {scores.gross}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {scores.penalty > 0 ? (
                          <span className="font-black text-rose-600">-{scores.penalty}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-black text-slate-900 text-sm">
                        {currentStatus === 'active' ? (
                          scores.final
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              currentStatus === 'disqualified'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {currentStatus === 'disqualified' ? (
                              <>
                                <Ban className="w-3 h-3" /> DQ
                              </>
                            ) : (
                              <>
                                <UserX className="w-3 h-3" /> Absent
                              </>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isFinalized}
                          value={edit.status}
                          onChange={(e) =>
                            setStatusEdits((prev) => ({
                              ...prev,
                              [t.id]: {
                                status: e.target.value as 'active' | 'absent' | 'disqualified',
                                reason: edit.reason,
                              },
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-semibold text-slate-800 disabled:opacity-50"
                        >
                          <option value="active">Active</option>
                          <option value="absent">Absent / No-Show</option>
                          <option value="disqualified">Disqualified (DQ)</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          disabled={isFinalized || edit.status === 'active'}
                          value={edit.status === 'active' ? '' : edit.reason}
                          onChange={(e) =>
                            setStatusEdits((prev) => ({
                              ...prev,
                              [t.id]: { status: edit.status, reason: e.target.value },
                            }))
                          }
                          placeholder={
                            edit.status === 'disqualified'
                              ? 'e.g. Plagiarism / Rule violation'
                              : edit.status === 'absent'
                              ? 'e.g. Did not check in'
                              : '—'
                          }
                          className="w-full min-w-[160px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isDirty ? (
                          <button
                            type="button"
                            disabled={isFinalized || savingStatusTeamId === t.id}
                            onClick={() => handleSaveTeamStatus(t.id, edit.status, edit.reason)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-blue-600 text-white rounded-lg text-[11px] font-bold disabled:opacity-50"
                          >
                            {savingStatusTeamId === t.id && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            Save
                          </button>
                        ) : currentStatus !== 'active' ? (
                          <button
                            type="button"
                            disabled={isFinalized || savingStatusTeamId === t.id}
                            onClick={() => handleSaveTeamStatus(t.id, 'active', '')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        ) : (
                          <span className="text-[11px] text-emerald-600 font-semibold">Active</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
