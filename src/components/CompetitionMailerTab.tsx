'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Mail,
  Send,
  Paperclip,
  FileText,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface MailMember {
  name: string;
  email?: string;
}

interface MailTeam {
  id: number;
  name: string;
  reg_number: string;
  college?: string;
  contact_email?: string;
  members?: MailMember[];
}

interface AttachmentDraft {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  dataUrl: string;
  isImage: boolean;
}

interface CompetitionMailerTabProps {
  competitionId: number;
  competitionName: string;
  adminName?: string;
  adminEmail?: string;
  teams: MailTeam[];
  onSent?: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ATTACHMENTS = 5;
const MAX_TOTAL_BYTES = 3 * 1024 * 1024; // 3 MB

const ALLOWED_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'webp', 'gif',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv',
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getTeamEmails(team: MailTeam, includeMembers: boolean): string[] {
  const set = new Set<string>();
  const add = (raw?: string) => {
    const cleaned = String(raw || '').trim().toLowerCase();
    if (cleaned && EMAIL_REGEX.test(cleaned)) set.add(cleaned);
  };
  add(team.contact_email);
  if (includeMembers && Array.isArray(team.members)) {
    team.members.forEach((m) => add(m.email));
  }
  return Array.from(set);
}

function renderFileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') {
    return <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />;
  }
  if (ext === 'pdf') {
    return <FileText className="w-5 h-5 text-rose-600 shrink-0" />;
  }
  return <FileText className="w-5 h-5 text-blue-600 shrink-0" />;
}

export const CompetitionMailerTab: React.FC<CompetitionMailerTabProps> = ({
  competitionId,
  competitionName,
  adminName = 'Administrator',
  adminEmail = '',
  teams,
  onSent,
}) => {
  const [mode, setMode] = useState<'all' | 'selected'>('all');
  const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([]);
  const [includeMembers, setIncludeMembers] = useState(true);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);
  const [showEmailsList, setShowEmailsList] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalAttachmentBytes = useMemo(
    () => attachments.reduce((sum, a) => sum + a.sizeBytes, 0),
    [attachments]
  );

  const activeTeams = useMemo(
    () =>
      mode === 'all'
        ? teams
        : teams.filter((t) => selectedTeamIds.includes(t.id)),
    [mode, teams, selectedTeamIds]
  );

  const recipientEmails = useMemo(() => {
    const set = new Set<string>();
    activeTeams.forEach((t) => {
      getTeamEmails(t, includeMembers).forEach((e) => set.add(e));
    });
    return Array.from(set);
  }, [activeTeams, includeMembers]);

  const toggleTeam = (teamId: number) => {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setFeedback(null);

    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      setFeedback({
        text: `You can attach up to ${MAX_ATTACHMENTS} files per email.`,
        type: 'error',
      });
      return;
    }

    let runningSize = totalAttachmentBytes;
    const newItems: AttachmentDraft[] = [];

    for (const file of files) {
      const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
      const isImage = file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);

      if (!isImage && !ALLOWED_EXTENSIONS.has(ext)) {
        setFeedback({
          text: `"${file.name}" is not supported. Allowed: Images, PDF, Word, Excel, PowerPoint, TXT, or CSV.`,
          type: 'error',
        });
        return;
      }
      if (runningSize + file.size > MAX_TOTAL_BYTES) {
        setFeedback({
          text: 'Total attachment size must stay under 3 MB.',
          type: 'error',
        });
        return;
      }
      runningSize += file.size;

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      newItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl,
        isImage,
      });
    }

    setAttachments((prev) => [...prev, ...newItems]);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (recipientEmails.length === 0) {
      setFeedback({
        text: 'No email addresses found for your selection. Please pick teams with valid emails.',
        type: 'error',
      });
      return;
    }

    if (!subject.trim() || !message.trim()) {
      setFeedback({
        text: 'Please enter both a subject and a message.',
        type: 'error',
      });
      return;
    }

    if (
      !confirm(
        `Send "${subject.trim()}" to ${recipientEmails.length} email address${
          recipientEmails.length === 1 ? '' : 'es'
        } across ${activeTeams.length} team${activeTeams.length === 1 ? '' : 's'}?`
      )
    ) {
      return;
    }

    try {
      setIsSending(true);
      const res = await fetch(`/api/competitions/${competitionId}/mail`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          team_ids: mode === 'selected' ? selectedTeamIds : [],
          include_members: includeMembers,
          subject: subject.trim(),
          message: message.trim(),
          attachments: attachments.map((a) => ({
            filename: a.filename,
            contentType: a.contentType,
            dataUrl: a.dataUrl,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send email');
      }

      setFeedback({ text: data.message, type: 'success' });
      setSubject('');
      setMessage('');
      setAttachments([]);
      if (onSent) onSent();
    } catch (err: any) {
      setFeedback({
        text: err?.message || 'Failed to send email. Please try again.',
        type: 'error',
      });
    } finally {
      setIsSending(false);
    }
  };

  const previewImages = attachments.filter((a) => a.isImage);
  const previewDocs = attachments.filter((a) => !a.isImage);

  return (
    <div className="max-w-3xl space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Team Mailer</h2>
              <p className="text-[11px] text-slate-500">
                Send updates to all registered teams or selected teams with images, PDFs, or docs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-slate-500" />
            {showPreview ? 'Back to Edit' : 'Preview'}
          </button>
        </div>

        {/* Status Alert */}
        {feedback && (
          <div
            className={`mx-5 mt-4 p-3 rounded-xl text-xs font-semibold flex items-start gap-2 border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            )}
            <span className="flex-1">{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-60 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {teams.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No teams registered yet. Once teams register, you can email them right here.
          </div>
        ) : showPreview ? (
          /* Branded Email Preview */
          <div className="p-5 bg-slate-100">
            <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="bg-slate-900 p-4 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/email-header.jpg"
                  alt="COMPETITION JUDGE"
                  className="max-h-14 mx-auto object-contain"
                />
              </div>
              <div className="p-6 space-y-3">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold uppercase tracking-wider">
                  {competitionName}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {subject.trim() || '(No subject yet)'}
                </h3>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {message.trim() || 'Your message will appear here...'}
                </p>

                {previewImages.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    {previewImages.map((att) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={att.id}
                        src={att.dataUrl}
                        alt={att.filename}
                        className="w-full h-auto rounded-lg border border-slate-200"
                      />
                    ))}
                  </div>
                )}

                {previewDocs.length > 0 && (
                  <div className="mt-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Attached Documents ({previewDocs.length})
                    </p>
                    <ul className="space-y-1 text-xs font-semibold text-slate-800">
                      {previewDocs.map((d) => (
                        <li key={d.id} className="flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                          <span className="truncate">{d.filename}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Email Footer with Sending Admin */}
              <div className="bg-slate-50 border-t border-slate-200 px-5 py-4 text-center space-y-1.5">
                <p className="text-xs font-extrabold text-slate-900">
                  COMPETITION <span className="text-blue-600">JUDGE</span> &middot; Smart Evaluation System
                </p>
                <p className="inline-block text-[11px] text-slate-900 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1">
                  <strong>Sent by Admin:</strong> {adminName}
                  {adminEmail ? ` | ${adminEmail}` : ''}
                </p>
                <p className="text-[10px] text-slate-400">
                  Sending to {recipientEmails.length} recipient{recipientEmails.length === 1 ? '' : 's'} (BCC)
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Simple Compose Form */
          <form onSubmit={handleSend} className="p-5 space-y-4">
            {/* Recipients */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Send To
                </label>

                <div className="inline-flex p-0.5 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setMode('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      mode === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    All Teams ({teams.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('selected')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      mode === 'selected'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Individual Teams
                  </button>
                </div>
              </div>

              {mode === 'selected' && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                  <div className="px-3 py-2 border-b border-slate-200 bg-white flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">
                      {selectedTeamIds.length} of {teams.length} team(s) selected
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedTeamIds(teams.map((t) => t.id))}
                        className="font-bold text-blue-600 hover:underline"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTeamIds([])}
                        className="font-bold text-slate-500 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-200">
                    {teams.map((t) => {
                      const count = getTeamEmails(t, includeMembers).length;
                      const checked = selectedTeamIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-colors ${
                            checked ? 'bg-blue-50/70' : 'hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTeam(t.id)}
                              className="w-4 h-4 rounded-sm border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-slate-900 block truncate">
                                {t.name}
                              </span>
                              {t.college && (
                                <span className="text-[11px] text-slate-500 block truncate">
                                  {t.college}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              count > 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {count} email{count === 1 ? '' : 's'}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeMembers}
                    onChange={(e) => setIncludeMembers(e.target.checked)}
                    className="w-3.5 h-3.5 rounded-sm border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Include all team members&rsquo; emails</span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowEmailsList((v) => !v)}
                  className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                >
                  <span>
                    {recipientEmails.length} recipient{recipientEmails.length === 1 ? '' : 's'} (sent via BCC)
                  </span>
                  {showEmailsList ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showEmailsList && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {recipientEmails.length === 0 ? (
                    <span className="text-[11px] text-slate-400">No emails selected yet.</span>
                  ) : (
                    recipientEmails.map((email) => (
                      <span
                        key={email}
                        className="text-[11px] font-mono bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md"
                      >
                        {email}
                      </span>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Subject *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Updated Schedule & Rulebook PDF"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900 font-medium"
              />
            </div>

            {/* Message */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Message *
              </label>
              <textarea
                rows={5}
                required
                maxLength={5000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your announcement or update for the teams..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-900 leading-relaxed"
              />
            </div>

            {/* File Attachments (Images, PDF, Word, Excel, PowerPoint, TXT, CSV) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Attachments <span className="font-normal text-slate-400">(Optional &bull; Images, PDF, Doc, Excel)</span>
                </label>
                <span className="text-[11px] text-slate-400">
                  {attachments.length}/{MAX_ATTACHMENTS} &bull; {formatBytes(totalAttachmentBytes)} / 3 MB
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                {attachments.map((att) =>
                  att.isImage ? (
                    <div
                      key={att.id}
                      className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0"
                      title={`${att.filename} (${formatBytes(att.sizeBytes)})`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={att.dataUrl}
                        alt={att.filename}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
                        title="Remove file"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={att.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 max-w-[220px]"
                      title={att.filename}
                    >
                      {renderFileIcon(att.filename)}
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 block truncate">
                          {att.filename}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {formatBytes(att.sizeBytes)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
                        title="Remove file"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                )}

                {attachments.length < MAX_ATTACHMENTS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-14 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 text-slate-500 hover:text-blue-700 inline-flex items-center gap-2 text-xs font-bold transition-colors"
                  >
                    <Paperclip className="w-4 h-4" />
                    Attach File
                  </button>
                )}
              </div>
            </div>

            {/* Submit Bar */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-[11px] text-slate-500">
                Email footer will show: <strong className="text-slate-700">Sent by Admin: {adminName}</strong>
              </p>
              <button
                type="submit"
                disabled={isSending || recipientEmails.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {isSending
                  ? 'Sending...'
                  : `Send Email (${recipientEmails.length})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
