import React from 'react';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md' | 'lg';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const norm = (status || '').toLowerCase();

  let styles = 'bg-slate-100 text-slate-700 border-slate-200';

  if (norm === 'active' || norm === 'in progress') {
    styles = 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-emerald-500/20';
  } else if (norm === 'completed' || norm === 'submitted' || norm === 'finalized') {
    styles = 'bg-blue-50 text-blue-700 border-blue-200 ring-1 ring-blue-500/20';
  } else if (norm === 'upcoming' || norm === 'pending' || norm === 'provisional') {
    styles = 'bg-amber-50 text-amber-700 border-amber-200 ring-1 ring-amber-500/20';
  } else if (norm === 'draft') {
    styles = 'bg-purple-50 text-purple-700 border-purple-200 ring-1 ring-purple-500/20';
  } else if (norm === 'deactivated' || norm === 'cancelled') {
    styles = 'bg-rose-50 text-rose-700 border-rose-200 ring-1 ring-rose-500/20';
  }

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5 font-medium',
  }[size];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold border ${sizeClasses} ${styles}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          norm === 'active'
            ? 'bg-emerald-500 animate-pulse'
            : norm === 'submitted' || norm === 'completed'
            ? 'bg-blue-500'
            : norm === 'upcoming' || norm === 'provisional'
            ? 'bg-amber-500'
            : norm === 'draft'
            ? 'bg-purple-500'
            : 'bg-slate-400'
        }`}
      />
      {status}
    </span>
  );
};
