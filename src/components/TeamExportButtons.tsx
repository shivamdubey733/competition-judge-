'use client';

import React, { useState } from 'react';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { loadTrophyLogo } from '@/lib/document-branding';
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
  adminName?: string;
  adminEmail?: string;
  teams: ExportTeam[];
}

function formatStatus(status?: string): string {
  if (status === 'absent') return 'Absent';
  if (status === 'disqualified') return 'Disqualified';
  return 'Active';
}

const FONT = 'Times New Roman';

export const TeamExportButtons: React.FC<TeamExportButtonsProps> = ({
  competitionName,
  eventDate = '',
  venue = '',
  adminName = 'Administrator',
  adminEmail = '',
  teams,
}) => {
  const [exporting, setExporting] = useState<'excel' | 'doc' | null>(null);

  const safeFileBase =
    competitionName.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_') || 'Competition';
  const adminHeaderLine = `Admin: ${adminName}${adminEmail ? `  |  ${adminEmail}` : ''}`;

  const handleExportExcel = () => {
    if (!teams.length) return;
    try {
      setExporting('excel');

      const totalMembers = teams.reduce(
        (sum, t) => sum + (Array.isArray(t.members) ? t.members.length : t.members_count || 0),
        0
      );
      const metaLine = [
        eventDate ? `Date: ${eventDate}` : '',
        venue ? `Venue: ${venue}` : '',
        `Total Teams: ${teams.length}`,
        `Total Members: ${totalMembers}`,
        `Exported: ${new Date().toLocaleString()}`,
      ]
        .filter(Boolean)
        .join('  |  ');

      // Sheet 1: Clean Teams Summary Table with Header & Footer
      const teamHeaders = [
        '#',
        'Reg ID',
        'Team Name',
        'College / Institution',
        'Team Contact Email',
        'Status',
        'Members Count',
        'Member Names',
        'Member Emails',
        'Member Phones',
        'Description',
      ];
      const teamRows = teams.map((t, idx) => {
        const members = Array.isArray(t.members) ? t.members : [];
        return [
          idx + 1,
          t.reg_number,
          t.name,
          t.college || '—',
          t.contact_email || '—',
          formatStatus(t.participation_status),
          members.length || t.members_count || 0,
          members.map((m) => (m.role ? `${m.name} (${m.role})` : m.name)).join(', ') || '—',
          members.map((m) => m.email).filter(Boolean).join(', ') || '—',
          members.map((m) => m.phone).filter(Boolean).join(', ') || '—',
          t.description || '—',
        ];
      });

      const teamsAoa: (string | number)[][] = [
        ['COMPETITION JUDGE — SMART EVALUATION SYSTEM'],
        [competitionName.toUpperCase()],
        [`Registered Teams Directory  |  ${metaLine}`],
        [adminHeaderLine],
        [],
        teamHeaders,
        ...teamRows,
      ];

      // Sheet 2: Individual Members Directory (1 row per member — great for attendance & certificates)
      const memberHeaders = [
        '#',
        'Reg ID',
        'Team Name',
        'College / Institution',
        'Member Name',
        'Role',
        'Member Email',
        'Member Phone',
        'Team Contact Email',
        'Status',
      ];
      const memberRows: (string | number)[][] = [];
      let rowNum = 1;
      teams.forEach((t) => {
        const members = Array.isArray(t.members) && t.members.length > 0 ? t.members : [];
        if (members.length === 0) {
          memberRows.push([
            rowNum++,
            t.reg_number,
            t.name,
            t.college || '—',
            '—',
            '—',
            '—',
            '—',
            t.contact_email || '—',
            formatStatus(t.participation_status),
          ]);
        } else {
          members.forEach((m) => {
            memberRows.push([
              rowNum++,
              t.reg_number,
              t.name,
              t.college || '—',
              m.name,
              m.role || 'Member',
              m.email || '—',
              m.phone || '—',
              t.contact_email || '—',
              formatStatus(t.participation_status),
            ]);
          });
        }
      });

      const membersAoa: (string | number)[][] = [
        ['COMPETITION JUDGE — SMART EVALUATION SYSTEM'],
        [`${competitionName.toUpperCase()} — MEMBERS DIRECTORY`],
        [metaLine],
        [adminHeaderLine],
        [],
        memberHeaders,
        ...memberRows,
      ];

      const wb = XLSX.utils.book_new();

      const wsTeams = XLSX.utils.aoa_to_sheet(teamsAoa);
      const teamLastCol = teamHeaders.length - 1;
      wsTeams['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: teamLastCol } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: teamLastCol } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: teamLastCol } },
        { s: { r: 3, c: 0 }, e: { r: 3, c: teamLastCol } },
      ];
      wsTeams['!cols'] = [
        { wch: 5 },
        { wch: 12 },
        { wch: 24 },
        { wch: 28 },
        { wch: 28 },
        { wch: 12 },
        { wch: 12 },
        { wch: 40 },
        { wch: 32 },
        { wch: 24 },
        { wch: 36 },
      ];
      XLSX.utils.book_append_sheet(wb, wsTeams, 'Teams Summary');

      const wsMembers = XLSX.utils.aoa_to_sheet(membersAoa);
      const memLastCol = memberHeaders.length - 1;
      wsMembers['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: memLastCol } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: memLastCol } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: memLastCol } },
        { s: { r: 3, c: 0 }, e: { r: 3, c: memLastCol } },
      ];
      wsMembers['!cols'] = [
        { wch: 5 },
        { wch: 12 },
        { wch: 22 },
        { wch: 28 },
        { wch: 24 },
        { wch: 14 },
        { wch: 28 },
        { wch: 16 },
        { wch: 28 },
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

  const handleExportDocx = async () => {
    if (!teams.length) return;
    try {
      setExporting('doc');

      const [docx, logo] = await Promise.all([import('docx'), loadTrophyLogo()]);
      const {
        AlignmentType,
        BorderStyle,
        Document,
        Header,
        ImageRun,
        Packer,
        PageOrientation,
        Paragraph,
        ShadingType,
        Table,
        TableCell,
        TableLayoutType,
        TableRow,
        TextRun,
        VerticalAlign,
        WidthType,
      } = docx;

      const totalMembers = teams.reduce(
        (sum, t) => sum + (Array.isArray(t.members) ? t.members.length : t.members_count || 0),
        0
      );

      // Total printable landscape width on Letter (11in - 0.9in margins = 10.1in = 14544 twips)
      // Tightly balanced column widths with no wasted gaps
      const TOTAL_WIDTH = 14544;
      const COL_WIDTHS = [500, 1150, 1950, 2450, 2750, 4794, 950]; // sum = 14544

      const cellBorders = {
        top: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
        bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
        left: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
        right: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
      };

      // Formal White Letterhead Header (matching reference layout):
      // [Trophy Logo]  COMPETITION JUDGE / Smart Evaluation System   |   Admin: <Name> / <Email>
      const logoColW = 1050;
      const brandColW = 7994;
      const adminColW = TOTAL_WIDTH - logoColW - brandColW; // 5500 twips

      const bottomDivider = {
        style: BorderStyle.SINGLE,
        size: 16, // crisp ~2pt bottom letterhead rule
        color: '0F172A',
      };

      const headerTable = new Table({
        width: { size: TOTAL_WIDTH, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: [logoColW, brandColW, adminColW],
        rows: [
          new TableRow({
            children: [
              // Left: Trophy badge icon
              new TableCell({
                width: { size: logoColW, type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  bottom: bottomDivider,
                  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                },
                margins: { top: 40, bottom: 130, left: 0, right: 80 },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  logo.bytes
                    ? new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new ImageRun({
                            data: logo.bytes,
                            type: 'png',
                            transformation: {
                              width: 60,
                              height: 60,
                            },
                          }),
                        ],
                      })
                    : new Paragraph({ children: [] }),
                ],
              }),
              // Middle: COMPETITION JUDGE + thin line + Smart Evaluation System
              new TableCell({
                width: { size: brandColW, type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  bottom: bottomDivider,
                  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                },
                margins: { top: 40, bottom: 130, left: 40, right: 160 },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 20 },
                    children: [
                      new TextRun({
                        text: 'COMPETITION JUDGE',
                        font: FONT,
                        size: 36, // 18pt bold
                        bold: true,
                        color: '0F172A',
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: 'Smart Evaluation System',
                        font: FONT,
                        size: 21, // 10.5pt
                        color: '475569',
                      }),
                    ],
                  }),
                ],
              }),
              // Right: Admin name & email only (right-aligned)
              new TableCell({
                width: { size: adminColW, type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  bottom: bottomDivider,
                  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                },
                margins: { top: 40, bottom: 130, left: 100, right: 0 },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: { before: 0, after: adminEmail ? 25 : 0 },
                    children: [
                      new TextRun({
                        text: `Admin: ${adminName || 'Administrator'}`,
                        font: FONT,
                        size: 22, // 11pt bold
                        bold: true,
                        color: '0F172A',
                      }),
                    ],
                  }),
                  ...(adminEmail
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          spacing: { before: 0, after: 0 },
                          children: [
                            new TextRun({
                              text: adminEmail,
                              font: FONT,
                              size: 20, // 10pt
                              color: '1E40AF',
                            }),
                          ],
                        }),
                      ]
                    : []),
                ],
              }),
            ],
          }),
        ],
      });

      // Metadata bar text
      const metaText = [
        eventDate ? `Date: ${eventDate}` : '',
        venue ? `Venue: ${venue}` : '',
        `Total Teams: ${teams.length}`,
        `Total Members: ${totalMembers}`,
        `Exported: ${new Date().toLocaleString()}`,
      ]
        .filter(Boolean)
        .join('   |   ');

      // Table Header Row (repeats automatically on every printed page)
      const headerLabels = [
        '#',
        'Reg ID',
        'Team Name',
        'College / Institution',
        'Contact Email',
        'Members (Name, Role, Email, Phone)',
        'Status',
      ];
      const headerRow = new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: headerLabels.map(
          (label, idx) =>
            new TableCell({
              width: { size: COL_WIDTHS[idx], type: WidthType.DXA },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 8, color: '0F172A' },
                bottom: { style: BorderStyle.SINGLE, size: 8, color: '0F172A' },
                left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
                right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
              },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
              margins: { top: 130, bottom: 130, left: 110, right: 110 },
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment:
                    idx === 0 || idx === 1 || idx === 6
                      ? AlignmentType.CENTER
                      : AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: label,
                      font: FONT,
                      size: 22, // 11pt bold
                      bold: true,
                      color: 'FFFFFF',
                    }),
                  ],
                }),
              ],
            })
        ),
      });

      // Data Rows
      const dataRows = teams.map((t, idx) => {
        const bgFill = idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';
        const members = Array.isArray(t.members) ? t.members : [];

        const memberParagraphs =
          members.length > 0
            ? members.map((m, mIdx) => {
                const metaParts = [m.role, m.email, m.phone].filter(Boolean).join('  •  ');
                return new Paragraph({
                  spacing: {
                    before: mIdx === 0 ? 0 : 70,
                    after: metaParts ? 20 : 0,
                    line: 260,
                  },
                  children: [
                    new TextRun({
                      text: m.name,
                      font: FONT,
                      size: 22, // 11pt bold
                      bold: true,
                      color: '0F172A',
                    }),
                    ...(metaParts
                      ? [
                          new TextRun({
                            text: metaParts,
                            break: 1,
                            font: FONT,
                            size: 20, // 10pt
                            color: '334155',
                          }),
                        ]
                      : []),
                  ],
                });
              })
            : [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: 'No members listed',
                      font: FONT,
                      size: 20,
                      italics: true,
                      color: '64748B',
                    }),
                  ],
                }),
              ];

        const baseCellProps = (colIdx: number) => ({
          width: { size: COL_WIDTHS[colIdx], type: WidthType.DXA },
          borders: cellBorders,
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: bgFill },
          margins: { top: 115, bottom: 115, left: 110, right: 110 },
          verticalAlign: VerticalAlign.TOP,
        });

        return new TableRow({
          cantSplit: true,
          children: [
            // #
            new TableCell({
              ...baseCellProps(0),
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: String(idx + 1),
                      font: FONT,
                      size: 22,
                      bold: true,
                      color: '0F172A',
                    }),
                  ],
                }),
              ],
            }),
            // Reg ID
            new TableCell({
              ...baseCellProps(1),
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: t.reg_number,
                      font: FONT,
                      size: 21,
                      bold: true,
                      color: '1E3A8A',
                    }),
                  ],
                }),
              ],
            }),
            // Team Name only (no project name/description underneath)
            new TableCell({
              ...baseCellProps(2),
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: t.name,
                      font: FONT,
                      size: 23, // 11.5pt bold
                      bold: true,
                      color: '0F172A',
                    }),
                  ],
                }),
              ],
            }),
            // College / Institution
            new TableCell({
              ...baseCellProps(3),
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: t.college || '—',
                      font: FONT,
                      size: 22, // 11pt
                      color: '0F172A',
                    }),
                  ],
                }),
              ],
            }),
            // Contact Email (wide 2.05in column so emails don't break mid-word)
            new TableCell({
              ...baseCellProps(4),
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: t.contact_email || '—',
                      font: FONT,
                      size: 21, // 10.5pt
                      color: '0F172A',
                    }),
                  ],
                }),
              ],
            }),
            // Members
            new TableCell({
              ...baseCellProps(5),
              children: memberParagraphs,
            }),
            // Status
            new TableCell({
              ...baseCellProps(6),
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: formatStatus(t.participation_status),
                      font: FONT,
                      size: 21,
                      bold: true,
                      color:
                        t.participation_status === 'disqualified'
                          ? 'B91C1C'
                          : t.participation_status === 'absent'
                          ? '475569'
                          : '065F46',
                    }),
                  ],
                }),
              ],
            }),
          ],
        });
      });

      const teamsTable = new Table({
        width: { size: TOTAL_WIDTH, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        columnWidths: COL_WIDTHS,
        rows: [headerRow, ...dataRows],
      });

      const doc = new Document({
        creator: adminName || 'COMPETITION JUDGE',
        title: `${competitionName} — Registered Teams Directory`,
        description: `Official Registered Teams Directory for ${competitionName}`,
        styles: {
          default: {
            document: {
              run: {
                font: FONT,
                size: 22,
                color: '0F172A',
              },
            },
          },
        },
        sections: [
          {
            properties: {
              page: {
                size: {
                  orientation: PageOrientation.LANDSCAPE,
                  width: 12240, // 8.5in (swapped automatically to height in landscape)
                  height: 15840, // 11in (swapped automatically to width in landscape)
                },
                margin: {
                  top: 1460, // room for repeating letterhead header
                  header: 320,
                  right: 648,
                  left: 648,
                  bottom: 648,
                  footer: 0,
                },
              },
            },
            headers: {
              default: new Header({
                children: [headerTable],
              }),
            },
            children: [
              // Big Bold Competition Title
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 80 },
                children: [
                  new TextRun({
                    text: competitionName.toUpperCase(),
                    font: FONT,
                    size: 52, // 26pt BOLD
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              // Clear Subtitle
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 140 },
                children: [
                  new TextRun({
                    text: 'REGISTERED TEAMS DIRECTORY',
                    font: FONT,
                    size: 26, // 13pt bold
                    bold: true,
                    color: '1E40AF',
                  }),
                ],
              }),
              // Structured Metadata Bar
              new Table({
                width: { size: TOTAL_WIDTH, type: WidthType.DXA },
                layout: TableLayoutType.FIXED,
                columnWidths: [TOTAL_WIDTH],
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: TOTAL_WIDTH, type: WidthType.DXA },
                        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
                        borders: {
                          top: { style: BorderStyle.SINGLE, size: 12, color: '0F172A' },
                          bottom: { style: BorderStyle.SINGLE, size: 12, color: '0F172A' },
                          left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                          right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                        },
                        margins: { top: 90, bottom: 90, left: 140, right: 140 },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            spacing: { before: 0, after: 0 },
                            children: [
                              new TextRun({
                                text: metaText,
                                font: FONT,
                                size: 21, // 10.5pt
                                bold: true,
                                color: '1E293B',
                              }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 180 },
                children: [],
              }),
              teamsTable,
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeFileBase}_Teams_Details.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Word document export failed:', err);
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
        onClick={handleExportDocx}
        className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
        title="Download all teams & members as Word (.docx)"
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
