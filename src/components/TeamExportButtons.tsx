'use client';

import React, { useState } from 'react';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import * as XLSX from 'xlsx';

interface ExportMember {
  id?: number;
  name: string;
  role?: string;
  email?: string;
  phone?: string;
}

interface ExportTeam {
  id: number;
  name: string;
  reg_number: string;
  college?: string;
  contact_email?: string;
  description?: string;
  participation_status?: string;
  members_count?: number;
  members?: ExportMember[];
}

interface TeamExportButtonsProps {
  competitionName: string;
  eventDate?: string;
  venue?: string;
  teams: ExportTeam[];
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatStatus(status?: string): string {
  if (status === 'absent') return 'Absent';
  if (status === 'disqualified') return 'Disqualified';
  return 'Active';
}

export const TeamExportButtons: React.FC<TeamExportButtonsProps> = ({
  competitionName,
  eventDate = '',
  venue = '',
  teams,
}) => {
  const [exporting, setExporting] = useState<'excel' | 'doc' | null>(null);

  const safeFileBase =
    competitionName.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_') || 'Competition';

  const handleExportExcel = () => {
    if (!teams.length) return;
    try {
      setExporting('excel');

      // Sheet 1: Clean Teams Summary Table
      const teamRows = teams.map((t, idx) => {
        const members = Array.isArray(t.members) ? t.members : [];
        return {
          '#': idx + 1,
          'Reg ID': t.reg_number,
          'Team Name': t.name,
          'College / Institution': t.college || '—',
          'Team Contact Email': t.contact_email || '—',
          Status: formatStatus(t.participation_status),
          'Members Count': members.length || t.members_count || 0,
          'Member Names': members.map((m) => (m.role ? `${m.name} (${m.role})` : m.name)).join(', ') || '—',
          'Member Emails': members.map((m) => m.email).filter(Boolean).join(', ') || '—',
          'Member Phones': members.map((m) => m.phone).filter(Boolean).join(', ') || '—',
          Description: t.description || '—',
        };
      });

      // Sheet 2: Individual Members Directory (1 row per member — great for attendance & certificates)
      const memberRows: Record<string, string | number>[] = [];
      let rowNum = 1;
      teams.forEach((t) => {
        const members = Array.isArray(t.members) && t.members.length > 0 ? t.members : [];
        if (members.length === 0) {
          memberRows.push({
            '#': rowNum++,
            'Reg ID': t.reg_number,
            'Team Name': t.name,
            'College / Institution': t.college || '—',
            'Member Name': '—',
            Role: '—',
            'Member Email': '—',
            'Member Phone': '—',
            'Team Contact Email': t.contact_email || '—',
            Status: formatStatus(t.participation_status),
          });
        } else {
          members.forEach((m) => {
            memberRows.push({
              '#': rowNum++,
              'Reg ID': t.reg_number,
              'Team Name': t.name,
              'College / Institution': t.college || '—',
              'Member Name': m.name,
              Role: m.role || 'Member',
              'Member Email': m.email || '—',
              'Member Phone': m.phone || '—',
              'Team Contact Email': t.contact_email || '—',
              Status: formatStatus(t.participation_status),
            });
          });
        }
      });

      const wb = XLSX.utils.book_new();
      const wsTeams = XLSX.utils.json_to_sheet(teamRows);
      wsTeams['!cols'] = [
        { wch: 5 },
        { wch: 12 },
        { wch: 24 },
        { wch: 28 },
        { wch: 26 },
        { wch: 12 },
        { wch: 12 },
        { wch: 40 },
        { wch: 32 },
        { wch: 24 },
        { wch: 36 },
      ];
      XLSX.utils.book_append_sheet(wb, wsTeams, 'Teams Summary');

      const wsMembers = XLSX.utils.json_to_sheet(memberRows);
      wsMembers['!cols'] = [
        { wch: 5 },
        { wch: 12 },
        { wch: 22 },
        { wch: 28 },
        { wch: 24 },
        { wch: 14 },
        { wch: 26 },
        { wch: 16 },
        { wch: 26 },
        { wch: 12 },
      ];
      XLSX.utils.book_append_sheet(wb, wsMembers, 'Members Directory');

      XLSX.writeFile(wb, `${safeFileBase}_Teams_Details.xlsx`);
    } catch (err) {
      console.error('Excel team export failed:', err);
      alert('Failed to export Excel file. Please try again.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportDoc = () => {
    if (!teams.length) return;
    try {
      setExporting('doc');

      const totalMembers = teams.reduce(
        (sum, t) => sum + (Array.isArray(t.members) ? t.members.length : t.members_count || 0),
        0
      );

      const rowsHtml = teams
        .map((t, idx) => {
          const members = Array.isArray(t.members) ? t.members : [];
          const memberDetailsHtml =
            members.length > 0
              ? members
                  .map((m) => {
                    const meta = [m.role, m.email, m.phone].filter(Boolean).join(' &bull; ');
                    return `<div style="margin-bottom:4px;"><strong>${escapeHtml(m.name)}</strong>${
                      meta ? `<br/><span style="color:#475569;font-size:10px;">${escapeHtml(meta).replace(/&amp;bull;/g, '&bull;')}</span>` : ''
                    }</div>`;
                  })
                  .join('')
              : '<span style="color:#94a3b8;">No members listed</span>';

          return `<tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;text-align:center;">${idx + 1}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;font-family:Consolas,monospace;font-weight:bold;">${escapeHtml(t.reg_number)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;">
              <strong>${escapeHtml(t.name)}</strong>
              ${t.description ? `<br/><span style="color:#64748b;font-size:10px;">${escapeHtml(t.description)}</span>` : ''}
            </td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;">${escapeHtml(t.college || '—')}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;">${escapeHtml(t.contact_email || '—')}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;">${memberDetailsHtml}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;text-align:center;">${escapeHtml(formatStatus(t.participation_status))}</td>
          </tr>`;
        })
        .join('');

      const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(competitionName)} - Registered Teams</title>
  <style>
    @page Section1 { size: 11in 8.5in; margin: 0.5in; mso-page-orientation: landscape; }
    div.Section1 { page: Section1; }
    body { font-family: Calibri, Arial, sans-serif; color: #0f172a; font-size: 11px; }
    h1 { margin: 0 0 4px 0; font-size: 18px; color: #0f172a; }
    p.meta { margin: 0 0 12px 0; color: #475569; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background-color: #0f172a; color: #ffffff; border: 1px solid #0f172a; padding: 8px; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; }
  </style>
</head>
<body>
  <div class="Section1">
    <h1>${escapeHtml(competitionName)} &mdash; Registered Teams Directory</h1>
    <p class="meta">
      ${eventDate ? `Date: <strong>${escapeHtml(eventDate)}</strong> &nbsp;|&nbsp; ` : ''}
      ${venue ? `Venue: <strong>${escapeHtml(venue)}</strong> &nbsp;|&nbsp; ` : ''}
      Total Teams: <strong>${teams.length}</strong> &nbsp;|&nbsp;
      Total Members: <strong>${totalMembers}</strong> &nbsp;|&nbsp;
      Exported: ${escapeHtml(new Date().toLocaleString())}
    </p>
    <table>
      <thead>
        <tr>
          <th style="text-align:center;width:4%;">#</th>
          <th style="width:10%;">Reg ID</th>
          <th style="width:18%;">Team Name</th>
          <th style="width:17%;">College / Institution</th>
          <th style="width:16%;">Contact Email</th>
          <th style="width:27%;">Members (Name, Role, Email, Phone)</th>
          <th style="text-align:center;width:8%;">Status</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <p style="margin-top:14px;color:#94a3b8;font-size:9px;text-align:right;">
      Generated by COMPETITION JUDGE &ndash; Smart Evaluation System
    </p>
  </div>
</body>
</html>`;

      const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeFileBase}_Teams_Details.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Doc team export failed:', err);
      alert('Failed to export Word document. Please try again.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={teams.length === 0 || exporting !== null}
        onClick={handleExportExcel}
        className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
        title="Download all teams & members as Excel (.xlsx)"
      >
        {exporting === 'excel' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
        )}
        Excel
      </button>

      <button
        type="button"
        disabled={teams.length === 0 || exporting !== null}
        onClick={handleExportDoc}
        className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
        title="Download all teams & members as Word (.doc)"
      >
        {exporting === 'doc' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <FileText className="w-3.5 h-3.5 text-blue-600" />
        )}
        Doc
      </button>
    </div>
  );
};
