'use client';

import React from 'react';
import { Trophy } from 'lucide-react';

interface BrandLoaderProps {
  message?: string;
  fading?: boolean;
  fullScreen?: boolean;
}

export const BrandLoader: React.FC<BrandLoaderProps> = ({
  message = 'Loading workspace...',
  fading = false,
  fullScreen = true,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`${
        fullScreen ? 'fixed inset-0 z-[100]' : 'relative w-full min-h-[420px] rounded-2xl border border-slate-200 shadow-xs'
      } flex flex-col items-center justify-center bg-white text-slate-900 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center px-6 text-center">
        {/* Clean static brand emblem */}
        <div className="w-12 h-12 rounded-2xl bg-slate-900 flex items-center justify-center shadow-sm mb-4">
          <Trophy className="w-6 h-6 text-amber-400" strokeWidth={2.2} />
        </div>

        {/* Crisp institutional wordmark */}
        <div className="font-black text-lg sm:text-xl tracking-tight text-slate-900 leading-none">
          COMPETITION <span className="text-blue-600">JUDGE</span>
        </div>
        <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 mt-1.5">
          Smart Evaluation System
        </div>

        {/* Minimal thin hairline progress bar */}
        <div className="w-40 h-0.5 bg-slate-100 rounded-full overflow-hidden mt-6 relative">
          <div className="absolute top-0 left-0 h-full w-16 rounded-full bg-slate-900 cj-loader-sweep" />
        </div>

        {/* Subtle status line */}
        <p className="text-xs font-medium text-slate-500 mt-3">
          {message}
        </p>
      </div>
    </div>
  );
};
