import React from 'react';
import { cn } from '@/lib/format';

export function Logo({
  size = 'md',
  showSubtitle = false,
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
}) {
  const boxSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-[17px]';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          boxSize,
          'relative flex items-center justify-center rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 shrink-0'
        )}
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-[62%] h-[62%]" aria-hidden="true">
          <path
            d="M4 16.5L9.2 11.2L13 14.4L20 6.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.8 6.5H20V10.7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="4" y="19" width="16" height="1.8" rx="0.9" fill="currentColor" fillOpacity="0.45" />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span className={cn(textSize, 'font-bold tracking-tight text-[var(--text-primary)]')}>
          Chart<span className="text-emerald-500">Log</span>
        </span>
        {showSubtitle && (
          <span className="text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)] mt-1">
            İşlem Günlüğü
          </span>
        )}
      </div>
    </div>
  );
}
