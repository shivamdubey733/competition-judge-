'use client';

import React from 'react';
import { HEADER_IMAGE_PATH } from '@/lib/document-branding';

interface PrintHeaderProps {
  competitionName: string;
  subtitle: string;
  metaLine?: string;
}

/**
 * Official Times New Roman document header shown ONLY when printing via browser.
 */
export const PrintDocumentHeader: React.FC<PrintHeaderProps> = ({
  competitionName,
  subtitle,
  metaLine,
}) => {
  return (
    <div
      className="hidden print:block w-full mb-5"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      {/* Full-width branded banner matching email header */}
      <div
        className="w-full overflow-hidden mb-4 flex items-center justify-center"
        style={{ backgroundColor: '#0f1a2e' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HEADER_IMAGE_PATH}
          alt="COMPETITION JUDGE - Smart Evaluation System"
          className="w-full h-auto max-h-[82px] object-contain block mx-auto"
        />
      </div>

      {/* Prominent Big Bold Competition Title */}
      <div className="text-center border-b-2 border-slate-900 pb-3 mb-3">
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
