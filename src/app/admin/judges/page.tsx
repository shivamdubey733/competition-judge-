'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AdminSidebar } from '@/components/AdminSidebar';
import {
  Users2,
  UserPlus,
  Search,
  CheckCircle2,
  XCircle,
  KeyRound,
  Edit2,
  Trash2,
  Building,
  Mail,
  Phone,
  Copy,
  Check,
  Trophy,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface JudgeRecord {
  judge_id: number;
  user_id: number;
  username: string;
  email: string;
  full_name: string;
  is_active: number;
  bio: string | null;
  organization: string | null;
  phone: string | null;
  created_at: string;
  assigned_competitions_count: number;
  completed_evaluations_count: number;
}

export default function ManageJudgesPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [judges, setJudges] = useState<JudgeRecord[]>([]);
  const [competitions, setCompetitions] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Create Judge Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    username: '',
    password: '',
    organization: '',
    bio: '',
    phone: '',
    selectedCompetitions: [] as number[],
    send_email: true,
  });

  // Edit Judge Modal
  const [editingJudge, setEditingJudge] = useState<JudgeRecord | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    organization: '',
    bio: '',
    phone: '',
    is_active: true,
  });

  // Reset Password Modal
  const [resetModalJudge, setResetModalJudge] = useState<JudgeRecord | null>(null);
  const [newTempPassword, setNewTempPassword] = useState('');
  const [sendResetEmail, setSendResetEmail] = useState(true);
  const [isCopied, setIsCopied] = useState(false);

  // Assign Competitions Modal
  const [assignModalJudge, setAssignModalJudge] = useState<JudgeRecord | null>(null);
  const [assignedCompIds, setAssignedCompIds] = useState<number[]>([]);

  const fetchJudgesAndData = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const [resJudges, resComps] = await Promise.all([
        fetch('/api/judges'),
        fetch('/api/competitions'),
      ]);

      if (!resJudges.ok) throw new Error('Failed to load judges');
      const [dataJudges, dataComps] = await Promise.all([
        resJudges.json(),
        resComps.ok ? resComps.json() : Promise.resolve({ competitions: [] }),
      ]);
      setJudges(dataJudges.judges || []);
      setCompetitions(dataComps.competitions || []);
    } catch (err: any) {
      setMessage({ text: err?.message || 'Error loading judges', type: 'error' });
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      router.push('/login');
      return;
    }
    if (user && user.role === 'admin') {
      fetchJudgesAndData();
    }
  }, [user, loading, router]);

  const generateRandomPassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$';
    let pass = 'Judge@';
    for (let i = 0; i < 4; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pass;
  };

  const handleOpenCreateModal = () => {
    const tempPass = generateRandomPassword();
    setCreateForm({
      name: '',
      email: '',
      username: '',
      password: tempPass,
      organization: '',
      bio: '',
      phone: '',
      selectedCompetitions: [],
      send_email: true,
    });
    setIsCreateModalOpen(true);
  };

  const handleCreateJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setMessage(null);
      const res = await fetch('/api/judges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createForm),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create judge');

      // If any competitions selected, assign them in parallel
      if (createForm.selectedCompetitions.length > 0 && data.judgeId) {
        await Promise.all(
          createForm.selectedCompetitions.map((compId) =>
            fetch(`/api/competitions/${compId}/judges`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ judge_ids: [data.judgeId] }),
            })
          )
        );
      }

      const emailNote = createForm.send_email
        ? data.emailSent
          ? ` • Credentials emailed to ${createForm.email}`
          : ` • Email not sent (${data.emailError || 'SMTP error'})`
        : '';

      setMessage({
        text: `Judge account created! Username: ${data.username} | Password: ${createForm.password}${emailNote}`,
        type: 'success',
      });
      setIsCreateModalOpen(false);
      fetchJudgesAndData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleOpenEditModal = (judge: JudgeRecord) => {
    setEditingJudge(judge);
    setEditForm({
      name: judge.full_name,
      email: judge.email,
      organization: judge.organization || '',
      bio: judge.bio || '',
      phone: judge.phone || '',
      is_active: Boolean(judge.is_active),
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJudge) return;

    try {
      const res = await fetch('/api/judges', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judge_id: editingJudge.judge_id,
          ...editForm,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update judge');

      setMessage({ text: 'Judge profile updated successfully.', type: 'success' });
      setEditingJudge(null);
      fetchJudgesAndData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleToggleStatus = async (judge: JudgeRecord) => {
    try {
      const newStatus = judge.is_active ? 0 : 1;
      const res = await fetch('/api/judges', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judge_id: judge.judge_id,
          is_active: newStatus,
        }),
      });

      if (!res.ok) throw new Error('Failed to update status');

      setMessage({
        text: `Judge ${judge.full_name} is now ${newStatus ? 'Activated' : 'Deactivated'}.`,
        type: 'success',
      });
      fetchJudgesAndData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleOpenResetPassword = (judge: JudgeRecord) => {
    setResetModalJudge(judge);
    setNewTempPassword(generateRandomPassword());
    setSendResetEmail(true);
    setIsCopied(false);
  };

  const handleSaveResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalJudge) return;

    try {
      const res = await fetch('/api/judges', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judge_id: resetModalJudge.judge_id,
          new_password: newTempPassword,
          send_email: sendResetEmail,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');

      const emailNote = sendResetEmail
        ? data.emailSent
          ? ` • Emailed to ${resetModalJudge.email}`
          : ` • Email not sent (${data.emailError || 'SMTP error'})`
        : '';

      setMessage({
        text: `Password for ${resetModalJudge.full_name} was reset to: ${newTempPassword}${emailNote}`,
        type: 'success',
      });
      setResetModalJudge(null);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleOpenAssignModal = async (judge: JudgeRecord) => {
    setAssignModalJudge(judge);
    try {
      const results = await Promise.all(
        competitions.map(async (comp) => {
          const res = await fetch(`/api/competitions/${comp.id}`);
          if (!res.ok) return null;
          const compData = await res.json();
          const isAssigned = compData.judges.some((j: any) => j.id === judge.judge_id);
          return isAssigned ? comp.id : null;
        })
      );
      setAssignedCompIds(results.filter((id): id is number => id !== null));
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalJudge) return;

    try {
      await Promise.all(
        competitions.map(async (comp) => {
          const isCurrentlyAssigned = assignedCompIds.includes(comp.id);
          const compRes = await fetch(`/api/competitions/${comp.id}`);
          if (!compRes.ok) return;
          const compData = await compRes.json();
          const wasAssigned = compData.judges.some((j: any) => j.id === assignModalJudge.judge_id);

          if (isCurrentlyAssigned && !wasAssigned) {
            await fetch(`/api/competitions/${comp.id}/judges`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ judge_ids: [assignModalJudge.judge_id] }),
            });
          } else if (!isCurrentlyAssigned && wasAssigned) {
            await fetch(`/api/competitions/${comp.id}/judges?judge_id=${assignModalJudge.judge_id}`, {
              method: 'DELETE',
            });
          }
        })
      );

      setMessage({ text: `Competition assignments updated for ${assignModalJudge.full_name}.`, type: 'success' });
      setAssignModalJudge(null);
      fetchJudgesAndData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const handleDeleteJudge = async (judge: JudgeRecord) => {
    if (!confirm(`Are you sure you want to delete judge "${judge.full_name}"? This will remove their user login and assigned evaluations.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/judges?judge_id=${judge.judge_id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete judge');

      setMessage({ text: `Judge ${judge.full_name} was deleted.`, type: 'success' });
      fetchJudgesAndData(true);
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const filteredJudges = judges.filter((j) => {
    const q = searchQuery.toLowerCase();
    return (
      j.full_name.toLowerCase().includes(q) ||
      j.username.toLowerCase().includes(q) ||
      j.email.toLowerCase().includes(q) ||
      (j.organization && j.organization.toLowerCase().includes(q))
    );
  });

  const totalJudges = judges.length;
  const activeJudges = judges.filter((j) => j.is_active).length;
  const totalCompletedEvaluations = judges.reduce((sum, j) => sum + (j.completed_evaluations_count || 0), 0);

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

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600/10 text-blue-600 rounded-xl">
                <Users2 className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Judge Management</h1>
                <p className="text-sm text-slate-500">
                  Provision judge accounts, manage login credentials, and assign evaluators to competitions
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchJudgesAndData(false)}
              className="p-2.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 shadow-xs"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-500/20 active:scale-[0.98] transition-all"
            >
              <UserPlus className="w-4 h-4" />
              Create Judge Account
            </button>
          </div>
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

        {/* Stats Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 mb-6 sm:mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Total Judges</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-slate-900">{totalJudges}</span>
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">Registered</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Active Evaluators</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-emerald-600">{activeJudges}</span>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                {totalJudges > 0 ? Math.round((activeJudges / totalJudges) * 100) : 0}% enabled
              </span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Suspended / Inactive</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-slate-600">{totalJudges - activeJudges}</span>
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">Disabled</span>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Submitted Scores</p>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-indigo-600">{totalCompletedEvaluations}</span>
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">Completed</span>
            </div>
          </div>
        </div>

        {/* Judges Table Section */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Controls bar */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by judge name, username, email, or institution..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:border-blue-500 focus:outline-hidden"
              />
            </div>

            <div className="text-xs font-semibold text-slate-500">
              Showing {filteredJudges.length} of {judges.length} judges
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-100/70 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">Judge & Credentials</th>
                  <th className="py-3.5 px-4">Username & Email</th>
                  <th className="py-3.5 px-4">Organization</th>
                  <th className="py-3.5 px-4 text-center">Competitions</th>
                  <th className="py-3.5 px-4 text-center">Evaluations</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto mb-2" />
                      <p className="text-xs text-slate-500">Loading judges...</p>
                    </td>
                  </tr>
                ) : filteredJudges.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-500">
                      <Users2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-slate-700">No judges found</p>
                      <p className="text-xs text-slate-400 mt-1">
                        {searchQuery ? 'Try matching another search query.' : 'Click "Create Judge Account" above to add evaluators.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredJudges.map((judge) => (
                    <tr key={judge.judge_id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Name & Bio */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase shadow-xs">
                            {judge.full_name.charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{judge.full_name}</div>
                            {judge.phone && (
                              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Phone className="w-3 h-3" />
                                {judge.phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Username & Email */}
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded w-fit mb-1">
                          @{judge.username}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1">
                          <Mail className="w-3 h-3 text-slate-400" />
                          {judge.email}
                        </div>
                      </td>

                      {/* Organization */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                          <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{judge.organization || 'Independent'}</span>
                        </div>
                        {judge.bio && (
                          <p className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5" title={judge.bio}>
                            {judge.bio}
                          </p>
                        )}
                      </td>

                      {/* Competitions count */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleOpenAssignModal(judge)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 transition-colors"
                          title="Click to view and edit assigned competitions"
                        >
                          <Trophy className="w-3 h-3 text-slate-500" />
                          <span>{judge.assigned_competitions_count}</span>
                        </button>
                      </td>

                      {/* Completed evaluations */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{judge.completed_evaluations_count}</span>
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleToggleStatus(judge)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
                            judge.is_active
                              ? 'bg-emerald-100/70 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-rose-100/70 text-rose-800 hover:bg-rose-200'
                          }`}
                          title="Click to toggle Active/Inactive"
                        >
                          {judge.is_active ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Active
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              Inactive
                            </>
                          )}
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenResetPassword(judge)}
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Reset Password"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEditModal(judge)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit Judge Details"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteJudge(judge)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Delete Judge"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal: Create Judge Account */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-blue-600" />
                  <h2 className="font-bold text-slate-900 text-base">Provision New Judge Account</h2>
                </div>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateJudge} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Dr. Robert Vance"
                      value={createForm.name}
                      onChange={(e) => {
                        const name = e.target.value;
                        const suggestedUser = name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20);
                        setCreateForm({
                          ...createForm,
                          name,
                          username: createForm.username || suggestedUser,
                        });
                      }}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Unique Username *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. robert_vance"
                      value={createForm.username}
                      onChange={(e) => setCreateForm({ ...createForm, username: e.target.value.toLowerCase().trim() })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="judge@institution.edu"
                      value={createForm.email}
                      onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Temporary Password *
                      </label>
                      <button
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, password: generateRandomPassword() })}
                        className="text-[11px] text-blue-600 hover:underline font-semibold"
                      >
                        Regenerate
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={createForm.password}
                        onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-mono font-bold pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => copyToClipboard(createForm.password)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        title="Copy password"
                      >
                        {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Organization / University
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Stanford University"
                      value={createForm.organization}
                      onChange={(e) => setCreateForm({ ...createForm, organization: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      placeholder="+1 (555) 000-0000"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bio & Expertise
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Short bio or judging domain expertise..."
                    value={createForm.bio}
                    onChange={(e) => setCreateForm({ ...createForm, bio: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                {/* Assign to Competitions */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Assign to Competitions (Optional)
                  </label>
                  <div className="space-y-2 max-h-36 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                    {competitions.length === 0 ? (
                      <p className="text-xs text-slate-400">No competitions created yet.</p>
                    ) : (
                      competitions.map((c) => (
                        <label key={c.id} className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={createForm.selectedCompetitions.includes(c.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCreateForm({
                                  ...createForm,
                                  selectedCompetitions: [...createForm.selectedCompetitions, c.id],
                                });
                              } else {
                                setCreateForm({
                                  ...createForm,
                                  selectedCompetitions: createForm.selectedCompetitions.filter((id) => id !== c.id),
                                });
                              }
                            }}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>{c.name}</span>
                          <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded ml-auto">
                            {c.status}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs font-semibold text-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createForm.send_email}
                    onChange={(e) => setCreateForm({ ...createForm, send_email: e.target.checked })}
                    className="rounded border-blue-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                  />
                  <span>Send login username &amp; password to the judge&apos;s email automatically</span>
                </label>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Create Account
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Edit Judge Profile */}
        {editingJudge && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="font-bold text-slate-900 text-base">Edit Judge Information</h2>
                <button
                  onClick={() => setEditingJudge(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Organization / University
                  </label>
                  <input
                    type="text"
                    value={editForm.organization}
                    onChange={(e) => setEditForm({ ...editForm, organization: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bio & Credentials
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.bio}
                    onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white text-slate-900"
                  />
                </div>

                <div className="pt-2">
                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.is_active}
                      onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                    <span>Account is Active and authorized to log in</span>
                  </label>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingJudge(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Reset Password */}
        {resetModalJudge && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2 text-amber-700">
                  <KeyRound className="w-5 h-5" />
                  <h2 className="font-bold text-slate-900 text-base">Reset Judge Password</h2>
                </div>
                <button
                  onClick={() => setResetModalJudge(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveResetPassword} className="p-6 space-y-4">
                <p className="text-xs text-slate-600">
                  Set a new temporary password for <strong>{resetModalJudge.full_name}</strong> (@{resetModalJudge.username}):
                </p>

                <div className="relative">
                  <input
                    type="text"
                    required
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(newTempPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    title="Copy password"
                  >
                    {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setNewTempPassword(generateRandomPassword())}
                    className="text-xs text-blue-600 hover:underline font-semibold"
                  >
                    Generate another password
                  </button>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs font-semibold text-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendResetEmail}
                    onChange={(e) => setSendResetEmail(e.target.checked)}
                    className="rounded border-blue-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                  />
                  <span>Email the new password to {resetModalJudge.email}</span>
                </label>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetModalJudge(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Assign Competitions */}
        {assignModalJudge && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-blue-600" />
                  <h2 className="font-bold text-slate-900 text-base">Assign Competitions</h2>
                </div>
                <button
                  onClick={() => setAssignModalJudge(null)}
                  className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveAssignments} className="p-6 space-y-4">
                <p className="text-xs text-slate-600">
                  Select which competitions <strong>{assignModalJudge.full_name}</strong> will evaluate:
                </p>

                <div className="space-y-2.5 max-h-60 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                  {competitions.length === 0 ? (
                    <p className="text-xs text-slate-400">No competitions found.</p>
                  ) : (
                    competitions.map((c) => (
                      <label key={c.id} className="flex items-center gap-2.5 text-xs text-slate-800 font-medium cursor-pointer p-1.5 hover:bg-white rounded-lg transition-colors">
                        <input
                          type="checkbox"
                          checked={assignedCompIds.includes(c.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setAssignedCompIds([...assignedCompIds, c.id]);
                            } else {
                              setAssignedCompIds(assignedCompIds.filter((id) => id !== c.id));
                            }
                          }}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                        />
                        <div className="flex-1">
                          <span className="font-semibold">{c.name}</span>
                          <span className="block text-[11px] text-slate-400">{c.venue}</span>
                        </div>
                        <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-bold">
                          {c.status}
                        </span>
                      </label>
                    ))
                  )}
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignModalJudge(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs"
                  >
                    Save Assignments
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
