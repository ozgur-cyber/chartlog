'use client';

import { useEffect, useRef } from 'react';
import { useToast } from '@/context/ToastContext';
import {
  CURRENCY_MAP,
  translateEvent,
  type EconomicCalendarEvent,
  type EconomicCalendarResponse,
} from '@/lib/economic-calendar';
import {
  ALERT_SETTINGS_EVENT,
  ensureServiceWorker,
  hasAlertFired,
  loadNewsAlertSettings,
  markAlertFired,
  playAlertChime,
  sendBrowserNotification,
  type NewsAlertSettings,
} from '@/lib/news-alerts';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || 'https://nzmyjsdvyxqroxmgrbth.supabase.co';
const CALENDAR_ENDPOINT = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/economic-calendar`;

export function NewsAlertMonitor() {
  const toast = useToast();
  const eventsCacheRef = useRef<{ events: EconomicCalendarEvent[]; fetchedAt: number }>({
    events: [],
    fetchedAt: 0,
  });

  useEffect(() => {
    let settings: NewsAlertSettings = loadNewsAlertSettings();
    let active = true;

    if (settings.enabled) {
      ensureServiceWorker();
    }

    const handleSettingsChange = (e: Event) => {
      const detail = (e as CustomEvent<NewsAlertSettings>).detail;
      settings = detail || loadNewsAlertSettings();
      if (settings.enabled) {
        ensureServiceWorker();
        void checkAlerts();
      }
    };

    async function loadEventsIfNeeded(): Promise<EconomicCalendarEvent[]> {
      const now = Date.now();
      if (
        eventsCacheRef.current.events.length > 0 &&
        now - eventsCacheRef.current.fetchedAt < 5 * 60 * 1000
      ) {
        return eventsCacheRef.current.events;
      }
      try {
        const res = await fetch(CALENDAR_ENDPOINT, { cache: 'no-store' });
        if (!res.ok) return eventsCacheRef.current.events;
        const data = (await res.json()) as EconomicCalendarResponse;
        const list = Array.isArray(data.events) ? data.events : [];
        eventsCacheRef.current = { events: list, fetchedAt: now };
        return list;
      } catch {
        return eventsCacheRef.current.events;
      }
    }

    async function checkAlerts() {
      if (!active || !settings.enabled) return;
      const list = await loadEventsIfNeeded();
      if (!active || list.length === 0) return;

      const nowMs = Date.now();
      const leadMs = settings.leadMinutes * 60 * 1000;

      for (const ev of list) {
        if (settings.onlyUsd && ev.country !== 'USD') continue;
        if (settings.onlyHighImpact && ev.impact !== 'High') continue;
        if (!settings.onlyHighImpact && ev.impact !== 'High' && ev.impact !== 'Medium') continue;

        const eventMs = new Date(ev.date).getTime();
        const diffMs = eventMs - nowMs;

        // Fire once when the event is between 0 and leadMinutes away
        if (diffMs > 0 && diffMs <= leadMs) {
          const dedupeKey = `${ev.id}|${settings.leadMinutes}`;
          if (hasAlertFired(dedupeKey)) continue;
          markAlertFired(dedupeKey);

          const minsLeft = Math.max(1, Math.ceil(diffMs / 60000));
          const { trTitle } = translateEvent(ev.title);
          const flag = CURRENCY_MAP[ev.country]?.flag || '🌐';
          const impactEmoji = ev.impact === 'High' ? '🔴' : '🟠';
          const title = `${impactEmoji} ${minsLeft} dk sonra: ${trTitle}`;
          const details = [
            `${flag} ${ev.country}`,
            ev.forecast ? `Beklenti: ${ev.forecast}` : '',
            ev.previous ? `Önceki: ${ev.previous}` : '',
          ]
            .filter(Boolean)
            .join(' · ');

          if (settings.soundEnabled) {
            playAlertChime();
          }

          toast.info(title, details || 'Yüksek volatiliteye dikkat edin.');

          if (settings.browserNotifyEnabled) {
            void sendBrowserNotification(title, details || 'ChartLog Ekonomik Takvim uyarısı', dedupeKey);
          }
        }
      }
    }

    window.addEventListener(ALERT_SETTINGS_EVENT, handleSettingsChange);
    const interval = window.setInterval(() => {
      void checkAlerts();
    }, 30_000);

    // Run an initial check shortly after mount
    const bootTimer = window.setTimeout(() => {
      void checkAlerts();
    }, 2500);

    return () => {
      active = false;
      window.removeEventListener(ALERT_SETTINGS_EVENT, handleSettingsChange);
      window.clearInterval(interval);
      window.clearTimeout(bootTimer);
    };
  }, [toast]);

  return null;
}
