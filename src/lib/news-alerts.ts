import { translateEvent, CURRENCY_MAP, type EconomicCalendarEvent } from './economic-calendar';

export type AlertLeadMinutes = 5 | 15 | 30 | 60;

export interface NewsAlertSettings {
  enabled: boolean;
  soundEnabled: boolean;
  browserNotifyEnabled: boolean;
  leadMinutes: AlertLeadMinutes;
  onlyUsd: boolean;
  onlyHighImpact: boolean;
}

export const DEFAULT_NEWS_ALERT_SETTINGS: NewsAlertSettings = {
  enabled: false,
  soundEnabled: true,
  browserNotifyEnabled: true,
  leadMinutes: 15,
  onlyUsd: true,
  onlyHighImpact: true,
};

const SETTINGS_KEY = 'chartlog_news_alert_settings_v1';
const FIRED_KEY = 'chartlog_news_alerts_fired_v1';
export const ALERT_SETTINGS_EVENT = 'chartlog-news-alert-settings-changed';

export function loadNewsAlertSettings(): NewsAlertSettings {
  if (typeof window === 'undefined') return DEFAULT_NEWS_ALERT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_NEWS_ALERT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<NewsAlertSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      soundEnabled: parsed.soundEnabled !== false,
      browserNotifyEnabled: parsed.browserNotifyEnabled !== false,
      leadMinutes: [5, 15, 30, 60].includes(Number(parsed.leadMinutes))
        ? (Number(parsed.leadMinutes) as AlertLeadMinutes)
        : 15,
      onlyUsd: parsed.onlyUsd !== false,
      onlyHighImpact: parsed.onlyHighImpact !== false,
    };
  } catch {
    return DEFAULT_NEWS_ALERT_SETTINGS;
  }
}

export function saveNewsAlertSettings(settings: NewsAlertSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent(ALERT_SETTINGS_EVENT, { detail: settings }));
  } catch {
    // Ignore storage errors
  }
}

export function hasAlertFired(eventKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(FIRED_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, number>;
    return Boolean(map[eventKey]);
  } catch {
    return false;
  }
}

export function markAlertFired(eventKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(FIRED_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    // Prune entries older than 7 days
    for (const k of Object.keys(map)) {
      if (now - map[k] > 7 * 24 * 60 * 60 * 1000) delete map[k];
    }
    map[eventKey] = now;
    window.localStorage.setItem(FIRED_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

/** Play a clean, subtle fintech dual-tone alert chime using Web Audio API. */
export function playAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playNote(880, 0, 0.22); // A5
    playNote(1174.66, 0.16, 0.34); // D6
  } catch {
    // Audio playback blocked before gesture
  }
}

export function getNotificationSupport(): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIosSafariBrowser: boolean;
} {
  if (typeof window === 'undefined') {
    return { supported: false, permission: 'unsupported', isIosSafariBrowser: false };
  }
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  const isIosSafariBrowser = isIos && !isStandalone;

  if (!('Notification' in window)) {
    return { supported: false, permission: 'unsupported', isIosSafariBrowser };
  }
  return {
    supported: true,
    permission: Notification.permission,
    isIosSafariBrowser,
  };
}

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch {
    return null;
  }
}

export async function sendBrowserNotification(title: string, body: string, tag?: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    icon: '/icon-192.png',
    badge: '/favicon.png',
    tag: tag || `chartlog-alert-${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration('/')) || (await ensureServiceWorker());
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

function formatIcsUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function buildVEventBlock(ev: EconomicCalendarEvent, leadMinutes: AlertLeadMinutes): string {
  const start = new Date(ev.date);
  const end = new Date(start.getTime() + 15 * 60 * 1000);
  const { trTitle, note } = translateEvent(ev.title);
  const flag = CURRENCY_MAP[ev.country]?.flag || '🌐';
  const impactBadge = ev.impact === 'High' ? '🔴' : ev.impact === 'Medium' ? '🟠' : '🟡';
  const summary = `${impactBadge} ${flag} ${ev.country}: ${trTitle}`;

  const descParts = [
    `ChartLog Ekonomik Takvim Uyarisi`,
    `Haber: ${trTitle} (${ev.title})`,
    ev.forecast ? `Beklenti: ${ev.forecast}` : '',
    ev.previous ? `Onceki: ${ev.previous}` : '',
    note ? `Not: ${note}` : '',
    `https://ozgur-cyber.github.io/ekonomik-takvim/`,
  ].filter(Boolean);

  const uid = `${ev.id.replace(/[^a-zA-Z0-9_-]/g, '')}@chartlog.app`;

  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${leadMinutes} dk sonra: ${summary}`)}`,
    `TRIGGER:-PT${leadMinutes}M`,
    'END:VALARM',
    'END:VEVENT',
  ].join('\r\n');
}

export function downloadCalendarIcs(
  events: EconomicCalendarEvent[],
  leadMinutes: AlertLeadMinutes,
  filename = 'chartlog-usd-haberler.ics'
): void {
  if (typeof window === 'undefined' || events.length === 0) return;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChartLog//Ekonomik Takvim//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ChartLog USD Haberleri',
    ...events.map((ev) => buildVEventBlock(ev, leadMinutes)),
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
