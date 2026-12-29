'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Printer, Loader2 } from 'lucide-react';
import { CompetitionResultsSummary } from '@/lib/scoring';
import * as XLSX from 'xlsx';

interface ExportButtonsProps {
  summary: CompetitionResultsSummary;
  showJudgeBreakdown?: boolean;
}

export const ExportButtons: React.FC<ExportButtonsProps> = ({ summary, showJudgeBreakdown = true }) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // 1. Export as Excel (.xlsx)
  const handleExportExcel = () => {
    try {
      setIsExportingExcel(true);

      // Prepare Leaderboard sheet
      const leaderboardData = summary.results.map((r) => {
        const pStatus = r.participation_status || 'active';
        const isInactive = pStatus !== 'active';
        const row: Record<string, any> = {
          Rank: isInactive ? '—' : r.rank,
          'Team Name': r.team_name,
          'Registration Number': r.reg_number,
          Status: pStatus === 'disqualified' ? 'Disqualified' : pStatus === 'absent' ? 'Absent' : r.is_fully_evaluated ? 'Completed' : 'Pending',
          'Gross Score': r.gross_score ?? r.final_score,
          Penalty: r.penalty_marks > 0 ? -r.penalty_marks : 0,
          'Penalty / Status Notes': [
            r.status_reason || '',
            ...(r.penalties || []).map((p) => `-${p.marks} ${p.category}${p.reason ? ` (${p.reason})` : ''}`),
          ]
            .filter(Boolean)
            .join('; '),
          'Final Score': isInactive ? '—' : r.final_score,
          'Average Score': isInactive ? '—' : r.average_score,
        };

        if (showJudgeBreakdown) {
          r.judge_scores.forEach((js, idx) => {
            row[`Judge ${idx + 1} (${js.judge_name})`] = js.status === 'submitted' ? js.total_score : `(${js.status})`;
          });
        }

        return row;
      });

      const wb = XLSX.utils.book_new();
      const wsLeaderboard = XLSX.utils.json_to_sheet(leaderboardData);
      XLSX.utils.book_append_sheet(wb, wsLeaderboard, 'Leaderboard');

      // Criteria Sheet
      const criteriaData = summary.criteria.map((c, i) => ({
        '#': i + 1,
        'Criterion Name': c.name,
        'Max Marks': c.max_marks,
      }));
      const wsCriteria = XLSX.utils.json_to_sheet(criteriaData);
      XLSX.utils.book_append_sheet(wb, wsCriteria, 'Judging Criteria');

      // Generate filename
      const safeName = summary.competition_name.replace(/[^a-zA-Z0-9_-]/g, '_');
      XLSX.writeFile(wb, `${safeName}_Official_Results.xlsx`);
    } catch (err) {
      console.error('Excel export error:', err);
      alert('Failed to export Excel file. Please try again.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // 2. Export as PDF
  const handleExportPdf = async () => {
    try {
      setIsExportingPdf(true);
      const { jsPDF } = await import('jspdf');
      const autoTableModule = await import('jspdf-autotable');
      const autoTable = (autoTableModule as any).default || autoTableModule;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

      // Title & Header
      doc.setFontSize(18);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text(summary.competition_name, 14, 18);

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text(
        `COMPETITION JUDGE - Official Scorecard & Leaderboard | Status: ${summary.status.toUpperCase()} ${
          summary.is_provisional ? '(PROVISIONAL)' : '(FINAL)'
        }`,
        14,
        24
      );
      doc.text(`Generated on: ${new Date().toLocaleString()} | Max Possible Score: ${summary.max_possible_final_score} pts`, 14, 29);

      // Table columns
      const headers = ['Rank', 'Team Name', 'Reg Number'];
      if (showJudgeBreakdown) {
        summary.results[0]?.judge_scores.forEach((js, idx) => {
          headers.push(`J${idx + 1}: ${js.judge_name.split(' ')[0]}`);
        });
      }
      headers.push('Penalty', 'Final Score', 'Avg Score', 'Status');

      // Table body
      const rows = summary.results.map((r) => {
        const pStatus = r.participation_status || 'active';
        const isInactive = pStatus !== 'active';
        const row = [
          isInactive ? '—' : `#${r.rank}${r.is_tied ? ' (T)' : ''}`,
          r.team_name,
          r.reg_number,
        ];

        if (showJudgeBreakdown) {
          r.judge_scores.forEach((js) => {
            row.push(js.status === 'submitted' ? String(js.total_score) : `(${js.status})`);
          });
        }

        row.push(
          r.penalty_marks > 0 ? `-${r.penalty_marks}` : '0',
          isInactive ? '—' : String(r.final_score),
          isInactive ? '—' : String(r.average_score),
          pStatus === 'disqualified'
            ? 'DQ'
            : pStatus === 'absent'
            ? 'Absent'
            : r.is_fully_evaluated
            ? 'Complete'
            : 'Pending'
        );

        return row;
      });

      autoTable(doc, {
        head: [headers],
        body: rows,
        startY: 35,
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 9,
        },
        styles: {
          fontSize: 9,
          cellPadding: 3,
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
      });

      const safeName = summary.competition_name.replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`${safeName}_Official_Results.pdf`);
    } catch (err) {
      console.error('PDF export error:', err);
      alert('Failed to generate PDF. You can also use the Print button to save as PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // 3. Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <button
        onClick={handleExportPdf}
        disabled={isExportingPdf}
        className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-all disabled:opacity-50"
      >
        {isExportingPdf ? (
          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
        ) : (
          <Download className="w-4 h-4 text-blue-400" />
        )}
        Export PDF
      </button>

      <button
        onClick={handleExportExcel}
        disabled={isExportingExcel}
        className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg shadow-sm transition-all disabled:opacity-50"
      >
        {isExportingExcel ? (
          <Loader2 className="w-4 h-4 animate-spin text-emerald-300" />
        ) : (
          <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
        )}
        Export Excel (.xlsx)
      </button>

      <button
        onClick={handlePrint}
        className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg shadow-sm transition-all"
      >
        <Printer className="w-4 h-4 text-slate-500" />
        Print Results
      </button>
    </div>
  );
};
