'use client';

import React from 'react';
import { Users } from 'lucide-react';
import { useSiteStats } from '@/hooks/useSiteStats';
import { cn } from '@/lib/format';

interface SiteStatsBadgeProps {
  variant?: 'hero' | 'topbar' | 'mobile-bar';
  className?: string;
}

export function SiteStatsBadge({ variant = 'topbar', className }: SiteStatsBadgeProps) {
  const stats = useSiteStats();

  const activeText = stats ? stats.activeNow.toLocaleString('tr-TR') : '—';
  const registeredText = stats ? stats.registeredCount.toLocaleString('tr-TR') : '—';

  if (variant === 'hero') {
    return (
      <div
        className={cn(
          'inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3.5 py-1.5 text-xs text-[var(--text-secondary)] shadow-xs',
          className
        )}
      >
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="font-num font-bold text-emerald-500">{activeText}</span>
          <span>kişi şu an aktif</span>
        </span>
        <span className="text-[var(--border-strong)]" aria-hidden>
          ·
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Users className="h-3.5 w-3.5 text-emerald-500" />
          <span className="font-num font-bold text-[var(--text-primary)]">{registeredText}</span>
          <span>kayıtlı kullanıcı</span>
        </span>
      </div>
    );
  }

  if (variant === 'mobile-bar') {
    return (
      <div
        className={cn(
          'lg:hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]',
          className
        )}
      >
        <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] min-w-0">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="font-num font-bold text-emerald-500">{activeText}</span>
          <span className="truncate">kişi aktif</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] shrink-0">
          <Users className="h-3 w-3 text-[var(--text-muted)]" />
          <span className="font-num font-bold text-[var(--text-primary)]">{registeredText}</span>
          <span>kayıtlı üye</span>
        </span>
      </div>
    );
  }

  // Desktop topbar pill
  return (
    <div
      title="Anlık aktif ziyaretçi ve toplam kayıtlı ChartLog kullanıcısı"
      className={cn(
        'hidden lg:inline-flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] shrink-0',
        className
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span className="font-num font-bold text-emerald-500">{activeText}</span>
        <span>Aktif</span>
      </span>
      <span className="text-[var(--border-strong)]" aria-hidden>
        ·
      </span>
      <span className="inline-flex items-center gap-1">
        <Users className="h-3 w-3 text-[var(--text-muted)]" />
        <span className="font-num font-bold text-[var(--text-primary)]">{registeredText}</span>
        <span>Kayıtlı</span>
      </span>
    </div>
  );
}
