'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Megaphone, X, ArrowRight } from 'lucide-react';
import { fetchSiteAnnouncement, type SiteAnnouncement } from '@/lib/admin';
import { cn } from '@/lib/format';

const DISMISSED_KEY = 'chartlog_dismissed_announcement_id';

const TONE_CLASSES: Record<SiteAnnouncement['tone'], string> = {
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  sky: 'border-sky-500/30 bg-sky-500/10 text-sky-400',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
  rose: 'border-rose-500/30 bg-rose-500/10 text-rose-400',
};

export function AnnouncementBanner() {
  const [announcement, setAnnouncement] = useState<SiteAnnouncement | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const ann = await fetchSiteAnnouncement();
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(DISMISSED_KEY);
        if (saved) setDismissedId(saved);
      } catch {
        // Ignore storage error
      }
      setAnnouncement(ann);
    }
    void load();

    const onUpdated = () => {
      void load();
    };
    window.addEventListener('chartlog-announcement-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('chartlog-announcement-updated', onUpdated);
    };
  }, []);

  if (!announcement || !announcement.active || announcement.id === dismissedId) {
    return null;
  }

  const handleDismiss = () => {
    setDismissedId(announcement.id);
    try {
      window.localStorage.setItem(DISMISSED_KEY, announcement.id);
    } catch {
      // Ignore
    }
  };

  const isExternal = Boolean(announcement.linkUrl && /^https?:\/\//i.test(announcement.linkUrl));

  return (
    <div
      className={cn(
        'border-b px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs',
        TONE_CLASSES[announcement.tone] || TONE_CLASSES.emerald
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Megaphone className="h-3.5 w-3.5 shrink-0" />
        <p className="min-w-0 break-words leading-snug">
          {announcement.title && <strong className="font-bold mr-1.5">{announcement.title}:</strong>}
          <span className="text-[var(--text-primary)]">{announcement.message}</span>
        </p>
        {announcement.linkUrl && (
          isExternal ? (
            <a
              href={announcement.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold underline shrink-0 hover:opacity-80"
            >
              <span>{announcement.linkLabel || 'İncele'}</span>
              <ArrowRight className="h-3 w-3" />
            </a>
          ) : (
            <Link
              href={announcement.linkUrl}
              className="inline-flex items-center gap-1 font-bold underline shrink-0 hover:opacity-80"
            >
              <span>{announcement.linkLabel || 'İncele'}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          )
        )}
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Duyuruyu kapat"
        className="p-1 rounded-md hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
