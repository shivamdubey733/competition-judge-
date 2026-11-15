'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Scale, CheckCircle2, AlertCircle } from 'lucide-react';

export const JudgeSidebar: React.FC = () => {
  const pathname = usePathname();

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 min-h-[calc(100vh-4rem)] flex flex-col justify-between p-4 shrink-0 shadow-xl border-r border-slate-800">
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Evaluation Portal
          </p>
          <nav className="space-y-1">
            <Link
              href="/judge"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                pathname === '/judge'
                  ? 'bg-blue-600/20 text-white font-semibold border-l-4 border-blue-500 pl-2.5'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Scale
                className={`w-4 h-4 ${
                  pathname === '/judge' ? 'text-blue-400' : 'text-slate-400'
                }`}
              />
              Assigned Competitions
            </Link>
          </nav>
        </div>

        {/* Judging Protocol Card */}
        <div className="bg-slate-800/70 p-3.5 rounded-xl border border-slate-700/60 text-xs space-y-2.5">
          <div className="flex items-center gap-2 font-bold text-slate-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Evaluation Integrity</span>
          </div>
          <ul className="space-y-1.5 text-[11px] text-slate-300 list-disc list-inside">
            <li>Marks are private and hidden from other evaluators.</li>
            <li>Use &quot;Save Draft&quot; to preserve your progress anytime.</li>
            <li>Once submitted, marks lock automatically.</li>
            <li>Admin can reopen an evaluation if revision is requested.</li>
          </ul>
        </div>
      </div>

      <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-[11px] text-amber-300 flex items-start gap-2">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
        <span>Ensure all criterion marks are entered within the maximum specified marks.</span>
      </div>
    </aside>
  );
};
