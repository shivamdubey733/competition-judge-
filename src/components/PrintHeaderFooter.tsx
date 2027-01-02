'use client';

import React from 'react';
import { TROPHY_LOGO_SVG } from '@/lib/document-branding';

interface PrintHeaderProps {
  competitionName: string;
  subtitle: string;
  metaLine?: string;
  adminName?: string;
  adminEmail?: string;
}

/**
 * Clean formal letterhead header shown ONLY when printing via browser.
 * Left: Trophy badge + COMPETITION JUDGE / Smart Evaluation System
 * Right: Admin name and email only
 */
export const PrintDocumentHeader: React.FC<PrintHeaderProps> = ({
  competitionName,
  subtitle,
  metaLine,
  adminName = 'Administrator',
  adminEmail = '',
}) => {
  return (
    <div
      className="hidden print:block w-full mb-5"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      {/* Formal White Letterhead Header */}
      <div
        className="w-full flex items-center justify-between gap-6 pb-3 mb-4"
        style={{ borderBottom: '2px solid #0f172a' }}
      >
        {/* Left: Trophy Logo + Brand Title (no inner underline) */}
        <div className="flex items-center gap-3.5">
          <div
            className="w-14 h-14 shrink-0"
            dangerouslySetInnerHTML={{ __html: TROPHY_LOGO_SVG }}
          />
          <div>
            <div
              className="font-bold text-slate-950 uppercase tracking-wider leading-tight"
              style={{
                fontFamily: '"Times New Roman", Times, serif',
                fontSize: '18pt',
              }}
            >
              COMPETITION JUDGE
            </div>
            <div
              className="text-slate-600 mt-0.5 tracking-wide"
              style={{
                fontFamily: '"Times New Roman", Times, serif',
                fontSize: '10.5pt',
              }}
            >
              Smart Evaluation System
            </div>
          </div>
        </div>

        {/* Right: Admin Name & Email only */}
        <div
          className="text-right text-slate-800 leading-snug"
          style={{
            fontFamily: '"Times New Roman", Times, serif',
            fontSize: '10.5pt',
          }}
        >
          <div className="font-bold text-slate-950">Admin: {adminName}</div>
          {adminEmail && <div className="text-blue-900">{adminEmail}</div>}
        </div>
      </div>

      {/* Prominent Big Bold Competition Title */}
      <div className="text-center pb-3 mb-3 border-b border-slate-300">
        <h1
          className="font-bold text-slate-950 uppercase tracking-wide leading-tight"
          style={{
            fontFamily: '"Times New Roman", Times, serif',
            fontSize: '26pt',
          }}
        >
          {competitionName}
        </h1>
        <p
          className="font-bold text-blue-900 mt-1"
          style={{
            fontFamily: '"Times New Roman", Times, serif',
            fontSize: '13.5pt',
          }}
        >
          {subtitle}
        </p>
        {metaLine && (
          <p
            className="text-slate-700 mt-1.5"
            style={{
              fontFamily: '"Times New Roman", Times, serif',
              fontSize: '10.5pt',
            }}
          >
            {metaLine}
          </p>
        )}
      </div>
    </div>
  );
};
