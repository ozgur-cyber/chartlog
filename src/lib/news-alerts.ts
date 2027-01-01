import { translateEvent, CURRENCY_MAP, type EconomicCalendarEvent } from './economic-calendar';

export type AlertLeadMinutes = 5 | 15 | 30 | 60;

export type BreakingSeverity = 'critical' | 'normal';

export interface BreakingNewsItem {
  id: string;
  titleTr: string;
  originalTitle: string;
  source: string;
  lang: 'tr' | 'en';
  category: string;
  severity: BreakingSeverity;
  publishedAt: string;
  url: string;
}

export interface BreakingNewsResponse {
  ok: boolean;
  updatedAt?: string;
  total?: number;
  criticalCount?: number;
  items: BreakingNewsItem[];
}

export interface NewsAlertSettings {
  enabled: boolean;
  soundEnabled: boolean;
  browserNotifyEnabled: boolean;
  pushSubscribed: boolean;
  leadMinutes: AlertLeadMinutes;
  onlyUsd: boolean;
  onlyHighImpact: boolean;
  breakingNewsEnabled: boolean;
}

export const DEFAULT_NEWS_ALERT_SETTINGS: NewsAlertSettings = {
  enabled: false,
  soundEnabled: true,
  browserNotifyEnabled: true,
  pushSubscribed: false,
  leadMinutes: 15,
  onlyUsd: true,
  onlyHighImpact: true,
  breakingNewsEnabled: true,
};

export const PUSH_API_BASE = 'https://chartlog-admin-api-production.up.railway.app/nf';
export const BREAKING_NEWS_ENDPOINT = `${PUSH_API_BASE}/breaking-news`;
export const VAPID_PUBLIC_KEY =
  'BJGykpVVpjcPJB-z2N9-Nqb3vnFNLgzZBDzW173Mr-5u6pFTo3tDgcXgKwkleV4LaFLgdNjqx88UjJsnLnXCGWs';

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
      pushSubscribed: Boolean(parsed.pushSubscribed),
      leadMinutes: [5, 15, 30, 60].includes(Number(parsed.leadMinutes))
        ? (Number(parsed.leadMinutes) as AlertLeadMinutes)
        : 15,
      onlyUsd: parsed.onlyUsd !== false,
      onlyHighImpact: parsed.onlyHighImpact !== false,
      breakingNewsEnabled: parsed.breakingNewsEnabled !== false,
    };
  } catch {
    return DEFAULT_NEWS_ALERT_SETTINGS;
  }
}

export async function fetchBreakingNews(limit = 20): Promise<BreakingNewsResponse> {
  const res = await fetch(`${BREAKING_NEWS_ENDPOINT}?limit=${limit}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Son dakika akışı alınamadı (${res.status})`);
  }
  const data = (await res.json()) as BreakingNewsResponse;
  return {
    ok: Boolean(data.ok),
    updatedAt: data.updatedAt,
    total: data.total,
    criticalCount: data.criticalCount,
    items: Array.isArray(data.items) ? data.items : [],
  };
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

    playNote(880, 0, 0.22);
    playNote(1174.66, 0.16, 0.34);
  } catch {
    // Audio playback blocked before gesture
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getNotificationSupport(): {
  supported: boolean;
  pushSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  isIosSafariBrowser: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      pushSupported: false,
      permission: 'unsupported',
      isIosSafariBrowser: false,
    };
  }
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  const isIosSafariBrowser = isIos && !isStandalone;

  const hasNotification = 'Notification' in window;
  const pushSupported =
    hasNotification && 'serviceWorker' in navigator && 'PushManager' in window;

  if (!hasNotification) {
    return {
      supported: false,
      pushSupported: false,
      permission: 'unsupported',
      isIosSafariBrowser,
    };
  }
  return {
    supported: true,
    pushSupported,
    permission: Notification.permission,
    isIosSafariBrowser,
  };
}

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  try {
    const reg = await ensureServiceWorker();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * Subscribe this device to real background Web Push notifications (works even when the site is closed!)
 * and persist the subscription + filter settings on our Netlify Push backend.
 */
export async function subscribeToBackgroundPush(
  settings: Pick<
    NewsAlertSettings,
    'leadMinutes' | 'onlyUsd' | 'onlyHighImpact' | 'breakingNewsEnabled'
  >
): Promise<{ ok: boolean; reason?: string }> {
  const support = getNotificationSupport();
  if (!support.pushSupported) {
    return {
      ok: false,
      reason: support.isIosSafariBrowser
        ? 'iPhone’da site kapalıyken bildirim almak için önce Safari’de Paylaş → Ana Ekrana Ekle yapıp ana ekrandaki ChartLog ikonundan açmalısın.'
        : 'Bu tarayıcı arka plan Web Push bildirimlerini desteklemiyor.',
    };
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = Notification.permission;
    }
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      reason: 'Bildirim izni verilmedi. Tarayıcı veya iPhone Ayarlar → Bildirimler bölümünden izin verebilirsin.',
    };
  }

  const reg = await ensureServiceWorker();
  if (!reg) {
    return { ok: false, reason: 'Service Worker kaydedilemedi.' };
  }

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : 'Push aboneliği oluşturulamadı.',
      };
    }
  }

  const res = await fetch(`${PUSH_API_BASE}/push-subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      leadMinutes: settings.leadMinutes,
      onlyUsd: settings.onlyUsd,
      onlyHighImpact: settings.onlyHighImpact,
      breakingNewsEnabled: settings.breakingNewsEnabled,
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    return { ok: false, reason: errBody?.error || 'Sunucu aboneliği kaydedemedi.' };
  }

  return { ok: true };
}

/** Sync updated preferences (leadMinutes, onlyUsd, onlyHighImpact, breakingNewsEnabled) to the server if Push is active. */
export async function syncBackgroundPushPreferences(
  settings: Pick<
    NewsAlertSettings,
    'leadMinutes' | 'onlyUsd' | 'onlyHighImpact' | 'breakingNewsEnabled'
  >
): Promise<boolean> {
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return false;
    const res = await fetch(`${PUSH_API_BASE}/push-subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        leadMinutes: settings.leadMinutes,
        onlyUsd: settings.onlyUsd,
        onlyHighImpact: settings.onlyHighImpact,
        breakingNewsEnabled: settings.breakingNewsEnabled,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeFromBackgroundPush(): Promise<void> {
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => {});
    await fetch(`${PUSH_API_BASE}/push-subscribe`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  } catch {
    // Ignore
  }
}

/** Send a real server-initiated encrypted Web Push test notification to this device. */
export async function sendServerTestPush(
  leadMinutes: AlertLeadMinutes,
  mode: 'calendar' | 'breaking' = 'calendar'
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const sub = await getActivePushSubscription();
    if (!sub) {
      return { ok: false, reason: 'Aktif arka plan Push aboneliği yok.' };
    }
    const res = await fetch(`${PUSH_API_BASE}/push-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        leadMinutes,
        mode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, reason: data?.error || `Sunucu hatası (${res.status})` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Test bildirimi gönderilemedi.' };
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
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
      const reg =
        (await navigator.serviceWorker.getRegistration('/')) || (await ensureServiceWorker());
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
    `https://chartlog-journal.github.io/ekonomik-takvim/`,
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
