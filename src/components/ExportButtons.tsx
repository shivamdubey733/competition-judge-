'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Printer, Loader2 } from 'lucide-react';
import { CompetitionResultsSummary } from '@/lib/scoring';
import { loadTrophyLogo } from '@/lib/document-branding';
import * as XLSX from 'xlsx';

interface ExportButtonsProps {
  summary: CompetitionResultsSummary;
  showJudgeBreakdown?: boolean;
}

export const ExportButtons: React.FC<ExportButtonsProps> = ({ summary, showJudgeBreakdown = true }) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const adminName = summary.created_by_name || 'Administrator';
  const adminEmail = summary.created_by_email || '';

  // 1. Export as Excel (.xlsx)
  const handleExportExcel = () => {
    try {
      setIsExportingExcel(true);

      const statusLabel = summary.is_provisional ? 'PROVISIONAL' : 'FINAL';
      const metaLine = [
        summary.event_date ? `Date: ${summary.event_date}` : '',
        summary.venue ? `Venue: ${summary.venue}` : '',
        `Status: ${summary.status.toUpperCase()} (${statusLabel})`,
        `Teams: ${summary.total_teams}`,
        `Judges: ${summary.total_judges}`,
        `Max Score: ${summary.max_possible_final_score} pts`,
      ]
        .filter(Boolean)
        .join('  |  ');

      const headerRows: (string | number)[][] = [
        ['COMPETITION JUDGE — SMART EVALUATION SYSTEM'],
        [summary.competition_name.toUpperCase()],
        [`Official Results & Leaderboard  |  ${metaLine}`],
        [`Admin: ${adminName}${adminEmail ? `  |  ${adminEmail}` : ''}  |  Exported: ${new Date().toLocaleString()}`],
        [],
      ];

      // Leaderboard table columns
      const tableHeaders = [
        'Rank',
        'Team Name',
        'Registration Number',
        'Status',
        'Gross Score',
        'Penalty',
        'Penalty / Status Notes',
        'Final Score',
        'Average Score',
      ];
      if (showJudgeBreakdown) {
        (summary.results[0]?.judge_scores || []).forEach((js, idx) => {
          tableHeaders.push(`Judge ${idx + 1} (${js.judge_name})`);
        });
      }

      const tableData = summary.results.map((r) => {
        const pStatus = r.participation_status || 'active';
        const isInactive = pStatus !== 'active';
        const row: (string | number)[] = [
          isInactive ? '—' : r.rank,
          r.team_name,
          r.reg_number,
          pStatus === 'disqualified'
            ? 'Disqualified'
            : pStatus === 'absent'
            ? 'Absent'
            : r.is_fully_evaluated
            ? 'Completed'
            : 'Pending',
          r.gross_score ?? r.final_score,
          r.penalty_marks > 0 ? -r.penalty_marks : 0,
          [
            r.status_reason || '',
            ...(r.penalties || []).map((p) => `-${p.marks} ${p.category}${p.reason ? ` (${p.reason})` : ''}`),
          ]
            .filter(Boolean)
            .join('; '),
          isInactive ? '—' : r.final_score,
          isInactive ? '—' : r.average_score,
        ];

        if (showJudgeBreakdown) {
          r.judge_scores.forEach((js) => {
            row.push(js.status === 'submitted' ? js.total_score : `(${js.status})`);
          });
        }
        return row;
      });

      const wb = XLSX.utils.book_new();
      const wsLeaderboard = XLSX.utils.aoa_to_sheet([
        ...headerRows,
        tableHeaders,
        ...tableData,
      ]);

      const lastCol = Math.max(0, tableHeaders.length - 1);
      wsLeaderboard['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: lastCol } },
        { s: { r: 3, c: 0 }, e: { r: 3, c: lastCol } },
      ];
      wsLeaderboard['!cols'] = [
        { wch: 8 },
        { wch: 26 },
        { wch: 16 },
        { wch: 14 },
        { wch: 13 },
        { wch: 10 },
        { wch: 30 },
        { wch: 13 },
        { wch: 13 },
        ...(showJudgeBreakdown
          ? (summary.results[0]?.judge_scores || []).map(() => ({ wch: 18 }))
          : []),
      ];
      XLSX.utils.book_append_sheet(wb, wsLeaderboard, 'Leaderboard');

      // Criteria Sheet (header only, no footer)
      const criteriaAoa: (string | number)[][] = [
        ['COMPETITION JUDGE — SMART EVALUATION SYSTEM'],
        [`${summary.competition_name.toUpperCase()} — JUDGING CRITERIA`],
        [`Admin: ${adminName}${adminEmail ? `  |  ${adminEmail}` : ''}`],
        [],
        ['#', 'Criterion Name', 'Max Marks'],
        ...summary.criteria.map((c, i) => [i + 1, c.name, c.max_marks]),
      ];
      const wsCriteria = XLSX.utils.aoa_to_sheet(criteriaAoa);
      wsCriteria['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: 2 } },
      ];
      wsCriteria['!cols'] = [{ wch: 6 }, { wch: 36 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, wsCriteria, 'Judging Criteria');

      const safeName = summary.competition_name.replace(/[^a-zA-Z0-9_-]/g, '_');
      XLSX.writeFile(wb, `${safeName}_Official_Results.xlsx`);
    } catch (err) {
      console.error('Excel export error:', err);
      alert('Failed to export Excel file. Please try again.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // 2. Export as Official PDF (Times New Roman + Header Banner + Repeating Admin Footer)
  const handleExportPdf = async () => {
    try {
      setIsExportingPdf(true);
      const [{ jsPDF }, autoTableModule, logo] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
        loadTrophyLogo(),
      ]);
      const autoTable = (autoTableModule as any).default || autoTableModule;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
      const marginX = 12;
      const usableWidth = pageWidth - marginX * 2; // 273mm

      const drawLetterheadHeader = () => {
        const topY = 7;
        const logoSize = 16;

        // Left: Competition Judge trophy badge PNG
        if (logo.dataUrl) {
          doc.addImage(logo.dataUrl, 'PNG', marginX, topY, logoSize, logoSize);
        }

        // Left text block: COMPETITION JUDGE + Smart Evaluation System (no inner line)
        const textX = marginX + (logo.dataUrl ? logoSize + 4 : 0);
        doc.setFont('times', 'bold');
        doc.setFontSize(17);
        doc.setTextColor(15, 23, 42);
        doc.text('COMPETITION JUDGE', textX, topY + 7.5);

        doc.setFont('times', 'normal');
        doc.setFontSize(10.5);
        doc.setTextColor(71, 85, 105);
        doc.text('Smart Evaluation System', textX, topY + 13);

        // Right: Admin name & email only (right-aligned)
        const rightX = pageWidth - marginX;
        doc.setFont('times', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`Admin: ${adminName}`, rightX, adminEmail ? topY + 7 : topY + 10, {
          align: 'right',
        });

        if (adminEmail) {
          doc.setFont('times', 'normal');
          doc.setFontSize(10);
          doc.setTextColor(30, 64, 175);
          doc.text(adminEmail, rightX, topY + 12.5, { align: 'right' });
        }

        // Crisp full-width bottom divider rule
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.65);
        doc.line(marginX, topY + 19.5, pageWidth - marginX, topY + 19.5);
      };

      // Draw page 1 letterhead + big bold Times New Roman title
      drawLetterheadHeader();

      doc.setFont('times', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(15, 23, 42);
      const titleText = summary.competition_name.toUpperCase();
      const titleLines = doc.splitTextToSize(titleText, usableWidth);
      doc.text(titleLines, pageWidth / 2, 39, { align: 'center' });

      const afterTitleY = 39 + (titleLines.length - 1) * 9.5 + 7;

      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(30, 64, 175);
      doc.text(
        `Official Results & Leaderboard (${summary.is_provisional ? 'Provisional' : 'Final'})`,
        pageWidth / 2,
        afterTitleY,
        { align: 'center' }
      );

      // Meta line
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(51, 65, 85);
      const metaParts = [
        summary.event_date ? `Date: ${summary.event_date}` : '',
        summary.venue ? `Venue: ${summary.venue}` : '',
        `Teams: ${summary.total_teams}`,
        `Judges: ${summary.total_judges}`,
        `Max Score: ${summary.max_possible_final_score} pts`,
        `Exported: ${new Date().toLocaleString()}`,
      ].filter(Boolean);
      doc.text(metaParts.join('  |  '), pageWidth / 2, afterTitleY + 6.5, { align: 'center' });

      // Divider rule under title block
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.6);
      doc.line(marginX, afterTitleY + 10, pageWidth - marginX, afterTitleY + 10);

      // Table columns
      const headers = ['Rank', 'Team Name', 'Reg ID'];
      if (showJudgeBreakdown) {
        summary.results[0]?.judge_scores.forEach((js, idx) => {
          headers.push(`J${idx + 1}: ${js.judge_name.split(' ')[0]}`);
        });
      }
      headers.push('Penalty', 'Final Score', 'Avg', 'Status');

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
        startY: afterTitleY + 14,
        margin: { top: 34, right: marginX, bottom: 12, left: marginX },
        theme: 'grid',
        styles: {
          font: 'times',
          fontSize: 10.5,
          cellPadding: 3.5,
          textColor: [15, 23, 42],
          lineColor: [148, 163, 184],
          lineWidth: 0.25,
          valign: 'middle',
        },
        headStyles: {
          font: 'times',
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 10.5,
          halign: 'center',
        },
        columnStyles: {
          0: { halign: 'center', fontStyle: 'bold' },
          1: { fontStyle: 'bold' },
          2: { halign: 'center' },
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        didDrawPage: (data: any) => {
          if (data.pageNumber > 1) {
            drawLetterheadHeader();
          }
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
