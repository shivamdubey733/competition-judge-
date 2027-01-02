'use client';

import React from 'react';
import { TROPHY_LOGO_SVG } from '@/lib/document-branding';

interface PrintHeaderProps {
  competitionName: string;
  subtitle: string;
  metaLine?: string;
  adminName?: string;
  adminEmail?: string;
  venue?: string;
}

/**
 * Clean formal letterhead header shown ONLY when printing via browser.
 * Left: Trophy badge + COMPETITION JUDGE / divider / Smart Evaluation System
 * Right: Competition creator admin name, email, and venue
 */
export const PrintDocumentHeader: React.FC<PrintHeaderProps> = ({
  competitionName,
  subtitle,
  metaLine,
  adminName = 'Administrator',
  adminEmail = '',
  venue = '',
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
        {/* Left: Trophy Logo + Brand Title */}
        <div className="flex items-center gap-3.5">
          <div
            className="w-14 h-14 shrink-0"
            dangerouslySetInnerHTML={{ __html: TROPHY_LOGO_SVG }}
          />
          <div>
            <div
              className="font-bold text-slate-950 uppercase tracking-wider leading-tight pb-1"
              style={{
                fontFamily: '"Times New Roman", Times, serif',
                fontSize: '18pt',
                borderBottom: '1px solid #334155',
              }}
            >
              COMPETITION JUDGE
            </div>
            <div
              className="text-slate-600 pt-1 tracking-wide"
              style={{
                fontFamily: '"Times New Roman", Times, serif',
                fontSize: '10.5pt',
              }}
            >
              Smart Evaluation System
            </div>
          </div>
        </div>

        {/* Right: Admin Contact Details */}
        <div
          className="text-right text-slate-800 leading-snug"
          style={{
            fontFamily: '"Times New Roman", Times, serif',
            fontSize: '10.5pt',
          }}
        >
          <div className="font-bold text-slate-950">{adminName}</div>
          {adminEmail && <div className="text-blue-900">{adminEmail}</div>}
          {venue && <div className="text-slate-600">{venue}</div>}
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

interface PrintFooterProps {
  adminName?: string;
  adminEmail?: string;
}

/**
 * Repeating document footer shown ONLY when printing via browser.
 * Displays the name and email of the admin who created the competition.
 */
export const PrintDocumentFooter: React.FC<PrintFooterProps> = ({
  adminName = 'Administrator',
  adminEmail = '',
}) => {
  return (
    <div
      className="hidden print:flex cj-print-footer-fixed items-center justify-between text-slate-800"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      <span>
        <strong>Created by:</strong> {adminName}
        {adminEmail ? (
          <>
            {' '}
            &nbsp;|&nbsp; <strong>Email:</strong> {adminEmail}
          </>
        ) : null}
      </span>
      <span className="text-slate-600">
        COMPETITION JUDGE &ndash; Smart Evaluation System
      </span>
    </div>
  );
};
