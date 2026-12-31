'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Globe2,
  Info,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { Button, Skeleton } from '@/components/ui/Primitives';
import { useToast } from '@/context/ToastContext';
import {
  CURRENCIES,
  CURRENCY_MAP,
  formatCountdown,
  getMarketSessionsStatus,
  translateEvent,
  type EconomicCalendarEvent,
  type EconomicCalendarResponse,
  type EconomicImpact,
} from '@/lib/economic-calendar';
import {
  DEFAULT_NEWS_ALERT_SETTINGS,
  downloadCalendarIcs,
  fetchBreakingNews,
  getActivePushSubscription,
  getNotificationSupport,
  loadNewsAlertSettings,
  playAlertChime,
  saveNewsAlertSettings,
  sendBrowserNotification,
  sendServerTestPush,
  subscribeToBackgroundPush,
  syncBackgroundPushPreferences,
  unsubscribeFromBackgroundPush,
  type AlertLeadMinutes,
  type BreakingNewsItem,
  type NewsAlertSettings,
} from '@/lib/news-alerts';
import { cn } from '@/lib/format';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || 'https://nzmyjsdvyxqroxmgrbth.supabase.co';
const CALENDAR_ENDPOINT = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/economic-calendar`;

type TimeScope = 'upcoming' | 'released' | 'all';

const IMPACT_META: Record<
  EconomicImpact,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    badgeClass: string;
    stripClass: string;
  }
> = {
  High: {
    label: 'Yüksek Etki',
    shortLabel: 'Yüksek',
    dotClass: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.75)]',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    stripClass: 'bg-rose-500',
  },
  Medium: {
    label: 'Orta Etki',
    shortLabel: 'Orta',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    stripClass: 'bg-amber-500',
  },
  Low: {
    label: 'Düşük Etki',
    shortLabel: 'Düşük',
    dotClass: 'bg-yellow-400/80',
    badgeClass: 'bg-yellow-500/12 text-yellow-400 border-yellow-500/25',
    stripClass: 'bg-yellow-400/80',
  },
  Holiday: {
    label: 'Resmi Tatil',
    shortLabel: 'Tatil',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-500/15 text-slate-400 border-slate-500/25',
    stripClass: 'bg-slate-500',
  },
};

function getLocalDayKey(isoDate: string): string {
  const d = new Date(isoDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayHeader(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatDayShort(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('tr-TR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatEventTime(isoDate: string): string {
  const d = new Date(isoDate);
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function getActualColorClass(ev: EconomicCalendarEvent): string {
  if (!ev.actual) return 'text-[var(--text-muted)]';
  if (
    typeof ev.actualNum === 'number' &&
    typeof ev.forecastNum === 'number' &&
    !Number.isNaN(ev.actualNum) &&
    !Number.isNaN(ev.forecastNum)
  ) {
    if (ev.actualNum > ev.forecastNum) return 'text-emerald-500';
    if (ev.actualNum < ev.forecastNum) return 'text-rose-400';
    return 'text-[var(--text-primary)]';
  }
  return 'text-emerald-500';
}

export default function EconomicCalendarPage() {
  const toast = useToast();
  const [events, setEvents] = useState<EconomicCalendarEvent[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters: default to Upcoming + USD + High & Medium so screen is crisp & live!
  const [timeScope, setTimeScope] = useState<TimeScope>('upcoming');
  const [currencyFilter, setCurrencyFilter] = useState<string>('USD');
  const [selectedImpacts, setSelectedImpacts] = useState<Record<EconomicImpact, boolean>>({
    High: true,
    Medium: true,
    Low: false,
    Holiday: true,
  });
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // News Alert & Background Push Settings
  const [alertSettings, setAlertSettings] = useState<NewsAlertSettings>(DEFAULT_NEWS_ALERT_SETTINGS);
  const [notifyPermission, setNotifyPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [isIosSafariBrowser, setIsIosSafariBrowser] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);
  const [testingBreaking, setTestingBreaking] = useState(false);

  // Live Breaking Market News state
  const [breakingItems, setBreakingItems] = useState<BreakingNewsItem[]>([]);
  const [breakingLoading, setBreakingLoading] = useState(true);
  const [breakingOnlyCritical, setBreakingOnlyCritical] = useState(false);
  const [showAllBreaking, setShowAllBreaking] = useState(false);

  useEffect(() => {
    let active = true;
    async function hydrateAlertState() {
      const saved = loadNewsAlertSettings();
      const sup = getNotificationSupport();
      const existingSub = await getActivePushSubscription();
      if (!active) return;
      setNotifyPermission(sup.permission);
      setIsIosSafariBrowser(sup.isIosSafariBrowser);
      const hasRealPush = Boolean(existingSub && sup.permission === 'granted');
      const merged = { ...saved, pushSubscribed: hasRealPush };
      setAlertSettings(merged);
      if (hasRealPush !== saved.pushSubscribed) {
        saveNewsAlertSettings(merged);
      }
    }
    void hydrateAlertState();
    return () => {
      active = false;
    };
  }, []);

  const updateAlertSettings = useCallback((patch: Partial<NewsAlertSettings>) => {
    setAlertSettings((prev) => {
      const next = { ...prev, ...patch };
      saveNewsAlertSettings(next);
      if (next.pushSubscribed) {
        void syncBackgroundPushPreferences({
          leadMinutes: next.leadMinutes,
          onlyUsd: next.onlyUsd,
          onlyHighImpact: next.onlyHighImpact,
          breakingNewsEnabled: next.breakingNewsEnabled,
        });
      }
      return next;
    });
  }, []);

  const handleToggleAlerts = async () => {
    const turningOn = !alertSettings.enabled || !alertSettings.pushSubscribed;
    setTogglingPush(true);
    try {
      if (turningOn) {
        const res = await subscribeToBackgroundPush({
          leadMinutes: alertSettings.leadMinutes,
          onlyUsd: alertSettings.onlyUsd,
          onlyHighImpact: alertSettings.onlyHighImpact,
          breakingNewsEnabled: alertSettings.breakingNewsEnabled,
        });
        const sup = getNotificationSupport();
        setNotifyPermission(sup.permission);

        if (res.ok) {
          const next: NewsAlertSettings = {
            ...alertSettings,
            enabled: true,
            browserNotifyEnabled: true,
            pushSubscribed: true,
          };
          setAlertSettings(next);
          saveNewsAlertSettings(next);
          if (next.soundEnabled) playAlertChime();
          toast.success(
            'Arka plan Push bildirimleri aktif!',
            `Site kapalıyken bile kritik verilerden ${next.leadMinutes} dk önce ve ani son dakika gelişmelerinde bildirim gelecek.`
          );
        } else {
          // Fall back to in-app live alerts while clearly explaining iOS Home Screen requirement if needed
          const next: NewsAlertSettings = {
            ...alertSettings,
            enabled: true,
            browserNotifyEnabled: sup.permission === 'granted',
            pushSubscribed: false,
          };
          setAlertSettings(next);
          saveNewsAlertSettings(next);
          if (next.soundEnabled) playAlertChime();
          toast.info('Uygulama içi alarm açıldı', res.reason || 'Arka plan Push bu tarayıcıda desteklenmiyor.');
        }
      } else {
        await unsubscribeFromBackgroundPush();
        const next: NewsAlertSettings = {
          ...alertSettings,
          enabled: false,
          pushSubscribed: false,
        };
        setAlertSettings(next);
        saveNewsAlertSettings(next);
        toast.info('Arka plan bildirimleri kapatıldı');
      }
    } finally {
      setTogglingPush(false);
    }
  };

  const handleTestAlert = async () => {
    setTestingAlert(true);
    try {
      if (alertSettings.soundEnabled) playAlertChime();

      if (alertSettings.pushSubscribed) {
        const pushRes = await sendServerTestPush(alertSettings.leadMinutes, 'calendar');
        if (pushRes.ok) {
          toast.success(
            'Gerçek sunucu Push bildirimi gönderildi!',
            'Birkaç saniye içinde telefonunun/bilgisayarının bildirim merkezine düşecek.'
          );
          return;
        }
      }

      const title = `🔴 ${alertSettings.leadMinutes} dk sonra: Tarım Dışı İstihdam (NFP)`;
      const body = '🇺🇸 USD · Beklenti: 70K · Önceki: -6K · Test bildirimi başarılı!';
      const sentNative =
        notifyPermission === 'granted'
          ? await sendBrowserNotification(title, body, `test-${Date.now()}`)
          : false;
      toast.success(
        title,
        sentNative
          ? 'Tarayıcı bildirimi + sesli uyarı çalıştı!'
          : 'Uygulama içi uyarı + sesli zil çalıştı! Site kapalıyken bildirim için ana ekrandaki ChartLog ikonundan "Arka Plan Bildirimini Aç"a bas.'
      );
    } finally {
      setTestingAlert(false);
    }
  };

  const handleTestBreakingAlert = async () => {
    setTestingBreaking(true);
    try {
      if (alertSettings.soundEnabled) playAlertChime();

      if (alertSettings.pushSubscribed) {
        const pushRes = await sendServerTestPush(alertSettings.leadMinutes, 'breaking');
        if (pushRes.ok) {
          toast.success(
            'Son Dakika Push testi gönderildi!',
            'Kilit ekranına örnek anlık piyasa gelişmesi bildirimi birkaç saniye içinde düşecek.'
          );
          return;
        }
      }

      const title = '🚨 SON DAKİKA · Jeopolitik / Piyasa Testi';
      const body =
        'Anlık gelişme uyarısı aktif! Küresel piyasalarda ani şok, Fed veya tarife gelişmesi olduğunda anında uyarılacaksın.';
      const sentNative =
        notifyPermission === 'granted'
          ? await sendBrowserNotification(title, body, `breaking-test-${Date.now()}`)
          : false;
      toast.success(
        title,
        sentNative
          ? 'Son dakika tarayıcı bildirimi + sesli uyarı çalıştı!'
          : 'Son dakika uygulama içi uyarısı çalıştı! Kilit ekranı bildirimi için Arka Plan Bildirimini Aç.'
      );
    } finally {
      setTestingBreaking(false);
    }
  };

  // Live clock for countdown & market sessions
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadBreakingFeed = useCallback(async () => {
    try {
      const data = await fetchBreakingNews(18);
      setBreakingItems(data.items);
    } catch {
      // Keep previous breaking items on transient error
    } finally {
      setBreakingLoading(false);
    }
  }, []);

  const fetchCalendar = useCallback(async () => {
    setRefreshing(true);
    setError(null);

    try {
      const [res] = await Promise.all([
        fetch(`${CALENDAR_ENDPOINT}?fresh=1`, { cache: 'no-store' }),
        loadBreakingFeed(),
      ]);
      if (!res.ok) {
        throw new Error(`Sunucu yanıtı: ${res.status}`);
      }
      const data = (await res.json()) as EconomicCalendarResponse;
      setEvents(Array.isArray(data.events) ? data.events : []);
      setUpdatedAt(data.updatedAt || new Date().toISOString());
    } catch {
      setError(
        'Ekonomik takvim verileri şu anda alınamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadBreakingFeed]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      try {
        const res = await fetch(CALENDAR_ENDPOINT, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error(`Sunucu yanıtı: ${res.status}`);
        }
        const data = (await res.json()) as EconomicCalendarResponse;
        if (cancelled) return;
        setEvents(Array.isArray(data.events) ? data.events : []);
        setUpdatedAt(data.updatedAt || new Date().toISOString());
      } catch {
        if (!cancelled) {
          setError(
            'Ekonomik takvim verileri şu anda alınamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    async function loadInitialBreaking() {
      try {
        const data = await fetchBreakingNews(18);
        if (!cancelled) {
          setBreakingItems(data.items);
        }
      } catch {
        // Silent fallback
      } finally {
        if (!cancelled) {
          setBreakingLoading(false);
        }
      }
    }

    void loadInitial();
    void loadInitialBreaking();
    const breakingInterval = setInterval(() => {
      void loadBreakingFeed();
    }, 90_000);

    return () => {
      cancelled = true;
      clearInterval(breakingInterval);
    };
  }, [loadBreakingFeed]);

  const nowMs = now.getTime();
  const todayKey = useMemo(() => getLocalDayKey(now.toISOString()), [now]);
  const sessionsState = useMemo(() => getMarketSessionsStatus(now), [now]);

  // Quick stats (High + Medium counts for USD and All)
  const usdRelevantCount = useMemo(
    () =>
      events.filter(
        (e) =>
          e.country === 'USD' &&
          (e.impact === 'High' || e.impact === 'Medium') &&
          (timeScope === 'all' ||
            (timeScope === 'upcoming'
              ? new Date(e.date).getTime() >= nowMs
              : new Date(e.date).getTime() < nowMs))
      ).length,
    [events, timeScope, nowMs]
  );

  const upcomingHighUsdCount = useMemo(
    () =>
      events.filter(
        (e) => e.country === 'USD' && e.impact === 'High' && new Date(e.date).getTime() >= nowMs
      ).length,
    [events, nowMs]
  );

  // Next upcoming High-impact USD event (with fallback to next upcoming Medium USD)
  const nextCriticalUsdEvent = useMemo(() => {
    const upcomingHigh = events.find(
      (e) => e.country === 'USD' && e.impact === 'High' && new Date(e.date).getTime() > nowMs
    );
    if (upcomingHigh) return upcomingHigh;

    return (
      events.find(
        (e) => e.country === 'USD' && e.impact === 'Medium' && new Date(e.date).getTime() > nowMs
      ) || null
    );
  }, [events, nowMs]);

  const matchesTimeScope = useCallback(
    (isoDate: string) => {
      const t = new Date(isoDate).getTime();
      if (timeScope === 'upcoming') return t >= nowMs;
      if (timeScope === 'released') return t < nowMs;
      return true;
    },
    [timeScope, nowMs]
  );

  // Available day tabs
  const availableDays = useMemo(() => {
    const dayMap = new Map<string, { hasHigh: boolean; count: number }>();
    for (const ev of events) {
      if (!matchesTimeScope(ev.date)) continue;
      if (currencyFilter !== 'ALL' && ev.country !== currencyFilter) continue;
      if (!selectedImpacts[ev.impact]) continue;
      const key = getLocalDayKey(ev.date);
      const curr = dayMap.get(key) || { hasHigh: false, count: 0 };
      curr.count += 1;
      if (ev.impact === 'High') curr.hasHigh = true;
      dayMap.set(key, curr);
    }
    const sorted = Array.from(dayMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    return timeScope === 'released' ? sorted.reverse() : sorted;
  }, [events, currencyFilter, selectedImpacts, matchesTimeScope, timeScope]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (!matchesTimeScope(ev.date)) return false;
      if (currencyFilter !== 'ALL' && ev.country !== currencyFilter) return false;
      if (!selectedImpacts[ev.impact]) return false;
      if (selectedDay !== 'all' && getLocalDayKey(ev.date) !== selectedDay) return false;
      if (q) {
        const { trTitle } = translateEvent(ev.title);
        const hay = `${ev.title} ${trTitle} ${ev.country}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, currencyFilter, selectedImpacts, selectedDay, searchQuery, matchesTimeScope]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, EconomicCalendarEvent[]>();
    for (const ev of filteredEvents) {
      const key = getLocalDayKey(ev.date);
      const list = map.get(key) || [];
      list.push(ev);
      map.set(key, list);
    }
    const sorted = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    return timeScope === 'released' ? sorted.reverse() : sorted;
  }, [filteredEvents, timeScope]);

  const nextUpcomingGlobalId = useMemo(() => {
    return filteredEvents.find((ev) => new Date(ev.date).getTime() > nowMs)?.id || null;
  }, [filteredEvents, nowMs]);

  const toggleImpact = (impact: EconomicImpact) => {
    setSelectedImpacts((prev) => ({ ...prev, [impact]: !prev[impact] }));
    setSelectedDay('all');
  };

  const applyPreset = (preset: 'usd' | 'high' | 'all') => {
    setSelectedDay('all');
    if (preset === 'usd') {
      setCurrencyFilter('USD');
      setSelectedImpacts({ High: true, Medium: true, Low: false, Holiday: true });
    } else if (preset === 'high') {
      setCurrencyFilter('ALL');
      setSelectedImpacts({ High: true, Medium: false, Low: false, Holiday: false });
    } else {
      setCurrencyFilter('ALL');
      setSelectedImpacts({ High: true, Medium: true, Low: false, Holiday: true });
    }
  };

  const localTzLabel = useMemo(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return tz === 'Europe/Istanbul' ? 'TR Saati (UTC+3)' : tz;
    } catch {
      return 'Yerel Saat';
    }
  }, []);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Ekonomik Takvim
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Canlı Piyasa Verisi
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Gerçekleşen veriler, önümüzdeki 15 günün kritik USD haberleri ve canlı seans saatleri ({localTzLabel}).
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {updatedAt && (
            <span className="text-[11px] text-[var(--text-muted)] font-num hidden sm:inline">
              Son çekim: {formatEventTime(updatedAt)}
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            loading={refreshing}
            onClick={() => fetchCalendar()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Yenile</span>
          </Button>
        </div>
      </div>

      {/* Top Hero Row: Next Critical USD Event + Live Market Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Next Critical USD Spotlight */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-400">
                <Flame className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Sıradaki Kritik USD Haberi
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Önümüzdeki 15 günde {upcomingHighUsdCount} kırmızı klasör USD verisi
                </p>
              </div>
            </div>
            <span className="text-base" aria-hidden>
              🇺🇸
            </span>
          </div>

          {loading ? (
            <div className="space-y-2.5 pt-1">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : nextCriticalUsdEvent ? (
            (() => {
              const translated = translateEvent(nextCriticalUsdEvent.title);
              const meta = IMPACT_META[nextCriticalUsdEvent.impact];
              return (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold',
                          meta.badgeClass
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] font-num">
                        {formatDayShort(getLocalDayKey(nextCriticalUsdEvent.date))} ·{' '}
                        {formatEventTime(nextCriticalUsdEvent.date)}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] mt-2 leading-snug">
                      {translated.trTitle}
                    </h2>
                    {translated.trTitle !== nextCriticalUsdEvent.title && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {nextCriticalUsdEvent.title}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <Clock className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Kalan Süre</span>
                    </div>
                    <span className="font-num text-sm sm:text-base font-bold text-emerald-500">
                      {formatCountdown(new Date(nextCriticalUsdEvent.date).getTime(), nowMs)}
                    </span>
                  </div>

                  {(nextCriticalUsdEvent.forecast || nextCriticalUsdEvent.previous) && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[10px] text-[var(--text-muted)] block">Beklenti</span>
                        <span className="font-num font-semibold text-[var(--text-primary)]">
                          {nextCriticalUsdEvent.forecast || '—'}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[10px] text-[var(--text-muted)] block">Önceki</span>
                        <span className="font-num font-semibold text-[var(--text-secondary)]">
                          {nextCriticalUsdEvent.previous || '—'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            <div className="rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
                <Sparkles className="h-4 w-4" />
                <span>Yaklaşan yüksek etkili USD verisi bulunamadı</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Yenile butonuna basarak güncel takvimi tekrar kontrol edebilirsin.
              </p>
            </div>
          )}
        </div>

        {/* Live Market Sessions Card */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 shrink-0">
                <Globe2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Canlı Piyasa Seansları
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {sessionsState.isWeekendClosed
                    ? 'Hafta sonu — Forex & Emtia kapalı (Kripto 7/24 açık)'
                    : 'Yaz/Kış (DST) otomatik · Yerel saatinize göre canlı hesaplanır'}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-2.5 py-1.5 font-num text-xs font-semibold text-[var(--text-primary)] shrink-0">
              <CalendarClock className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                {now.toLocaleTimeString('tr-TR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            </div>
          </div>

          {/* Active Overlap or Weekend Reopen Banner */}
          {sessionsState.isWeekendClosed && sessionsState.weekendReopenText ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-[11px]">
              <span className="font-semibold text-indigo-400">
                Hafta Sonu Kapanışı · Pazar 17:00 NY (Pazartesi açılışı)
              </span>
              <span className="font-num font-bold text-indigo-400">
                {sessionsState.weekendReopenText}
              </span>
            </div>
          ) : sessionsState.activeOverlap ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Flame className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="font-bold text-amber-500 truncate">
                  {sessionsState.activeOverlap.name} Aktif
                </span>
                <span className="text-[var(--text-secondary)] hidden sm:inline truncate">
                  · {sessionsState.activeOverlap.volumeNote}
                </span>
              </div>
              <span className="font-num font-bold text-amber-500 shrink-0">
                {sessionsState.activeOverlap.localHoursText}
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {sessionsState.sessions.map((s) => (
              <div
                key={s.id}
                title={`${s.name} yerel saati: ${s.cityHoursText} ${s.tzAbbr}`}
                className={cn(
                  'rounded-xl border p-2.5 sm:p-3 transition-colors min-w-0 flex flex-col justify-between gap-1.5',
                  s.isOpen
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-[var(--bg-surface-alt)]/70 border-[var(--border-subtle)]'
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-[10px] font-bold',
                      s.isOpen ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full shrink-0',
                        s.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-[var(--text-muted)]/50'
                      )}
                    />
                    {s.isOpen ? 'AÇIK' : 'KAPALI'}
                  </span>
                  <span className="font-num text-[10px] text-[var(--text-muted)] truncate">
                    {s.cityClockText} {s.tzAbbr}
                  </span>
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                    <span className="mr-1" aria-hidden>
                      {s.flag}
                    </span>
                    {s.name}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                    {s.pairsHint}
                  </p>
                </div>

                <div className="space-y-1 pt-0.5">
                  <p className="font-num text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.localHoursText}
                  </p>
                  <div className="h-1 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        s.isOpen ? 'bg-emerald-500' : 'bg-transparent'
                      )}
                      style={{ width: `${s.progressPercent}%` }}
                    />
                  </div>
                  <p
                    className={cn(
                      'font-num text-[10px] truncate',
                      s.isOpen ? 'text-emerald-500 font-medium' : 'text-[var(--text-muted)]'
                    )}
                  >
                    {s.countdownLabel}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Dynamic DST-Adjusted Overlap Strip */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-semibold text-[var(--text-muted)] mr-0.5">
              Çakışmalar:
            </span>
            {sessionsState.overlaps.map((ov) => (
              <span
                key={ov.id}
                title={ov.volumeNote}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-num',
                  ov.isOpen
                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-500 font-bold'
                    : 'bg-[var(--bg-surface-alt)]/70 border-[var(--border-subtle)] text-[var(--text-muted)]'
                )}
              >
                {ov.isOpen && <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />}
                <span>{ov.shortName}</span>
                <span className="opacity-85">{ov.localHoursText}</span>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>
              Kırmızı klasör (Yüksek Etki) USD haberlerinden 15 dakika önce ve sonra yüksek spread
              ve ani likidite hareketlerine dikkat edin.
            </span>
          </div>
        </div>
      </div>

      {/* News Alerts & iPhone Calendar Alarm Center */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5 border border-emerald-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <div
              className={cn(
                'h-9 w-9 rounded-xl border flex items-center justify-center shrink-0',
                alertSettings.enabled
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                  : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-muted)]'
              )}
            >
              {alertSettings.enabled ? (
                <BellRing className="h-4.5 w-4.5" />
              ) : (
                <Bell className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  Arka Plan Haber &amp; Son Dakika Bildirimleri (Push)
                </h2>
                {alertSettings.pushSubscribed ? (
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                    Arka Plan Push Aktif · {alertSettings.leadMinutes} dk önce
                    {alertSettings.breakingNewsEnabled ? ' + Son Dakika' : ''}
                  </span>
                ) : alertSettings.enabled ? (
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                    Sadece Uygulama İçi · {alertSettings.leadMinutes} dk önce
                  </span>
                ) : (
                  <span className="rounded-full bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                    Kapalı
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {alertSettings.pushSubscribed
                  ? 'Site tamamen kapalıyken bile sunucu her 5 dakikada bir kontrol eder; hem kritik verilerden önce hem de ani son dakika gelişmelerinde kilit ekranına bildirim atar.'
                  : 'Site kapalıyken bile takvim verilerinden önce ve ani piyasa gelişmelerinde kilit ekranı bildirimi almak için Arka Plan Bildirimini Aç.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <Button
              size="sm"
              loading={togglingPush}
              variant={alertSettings.pushSubscribed ? 'secondary' : 'primary'}
              onClick={handleToggleAlerts}
            >
              {alertSettings.pushSubscribed ? (
                <>
                  <BellOff className="h-3.5 w-3.5" />
                  <span>Bildirimi Kapat</span>
                </>
              ) : (
                <>
                  <BellRing className="h-3.5 w-3.5" />
                  <span>Arka Plan Bildirimini Aç</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Settings Row */}
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-[var(--text-muted)] mr-1">Önceden uyar:</span>
            {([5, 15, 30, 60] as AlertLeadMinutes[]).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => updateAlertSettings({ leadMinutes: mins })}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer font-num',
                  alertSettings.leadMinutes === mins
                    ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                    : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                )}
              >
                {mins} dk
              </button>
            ))}
          </div>

          <span className="hidden sm:inline text-[var(--border-subtle)] mx-0.5">|</span>

          <button
            type="button"
            onClick={() =>
              updateAlertSettings({ breakingNewsEnabled: !alertSettings.breakingNewsEnabled })
            }
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer',
              alertSettings.breakingNewsEnabled
                ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                : 'bg-[var(--bg-surface-alt)] text-[var(--text-muted)] border-[var(--border-subtle)]'
            )}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>
              {alertSettings.breakingNewsEnabled
                ? '🚨 Anlık Gelişmeler Açık'
                : 'Anlık Gelişmeler Kapalı'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateAlertSettings({ onlyUsd: !alertSettings.onlyUsd })}
            className={cn(
              'rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer',
              alertSettings.onlyUsd
                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
                : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            )}
          >
            {alertSettings.onlyUsd ? '🇺🇸 Sadece USD' : '🌍 Tüm Birimler'}
          </button>

          <button
            type="button"
            onClick={() => updateAlertSettings({ onlyHighImpact: !alertSettings.onlyHighImpact })}
            className={cn(
              'rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer',
              alertSettings.onlyHighImpact
                ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                : 'bg-amber-500/15 text-amber-400 border-amber-500/35'
            )}
          >
            {alertSettings.onlyHighImpact ? '🔴 Sadece Kırmızı Klasör' : '🟠 Yüksek + Orta Etki'}
          </button>

          <button
            type="button"
            onClick={() => updateAlertSettings({ soundEnabled: !alertSettings.soundEnabled })}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer',
              alertSettings.soundEnabled
                ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                : 'bg-[var(--bg-surface-alt)] text-[var(--text-muted)] border-[var(--border-subtle)]'
            )}
          >
            {alertSettings.soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>{alertSettings.soundEnabled ? 'Ses Açık' : 'Ses Kapalı'}</span>
          </button>
        </div>

        {/* Action Buttons: 1-Tap Apple Calendar Bulk Alarms + Test Alerts */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 pt-1">
          {(() => {
            const matchingUpcoming = events.filter((ev) => {
              if (new Date(ev.date).getTime() <= nowMs) return false;
              if (alertSettings.onlyUsd && ev.country !== 'USD') return false;
              if (alertSettings.onlyHighImpact) return ev.impact === 'High';
              return ev.impact === 'High' || ev.impact === 'Medium';
            });
            return (
              <Button
                size="sm"
                variant="primary"
                disabled={matchingUpcoming.length === 0}
                onClick={() => {
                  downloadCalendarIcs(
                    matchingUpcoming,
                    alertSettings.leadMinutes,
                    `chartlog-kritik-haberler-${alertSettings.leadMinutes}dk.ics`
                  );
                  toast.success(
                    `${matchingUpcoming.length} haber için takvim alarmı indirildi`,
                    `iPhone'da açıp "Tümünü Ekle" dediğinde her haberden ${alertSettings.leadMinutes} dk önce kilit ekranında çalar.`
                  );
                }}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>
                  iPhone Takvimine Ekle ({matchingUpcoming.length} Haber · {alertSettings.leadMinutes}{' '}
                  dk Alarm)
                </span>
              </Button>
            );
          })()}

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" loading={testingAlert} onClick={handleTestAlert}>
              <BellRing className="h-3.5 w-3.5" />
              <span>Takvim Testi</span>
            </Button>

            <Button
              size="sm"
              variant="secondary"
              loading={testingBreaking}
              onClick={handleTestBreakingAlert}
            >
              <Zap className="h-3.5 w-3.5 text-rose-400" />
              <span>Son Dakika Testi</span>
            </Button>
          </div>
        </div>

        {isIosSafariBrowser && (
          <p className="text-[11px] text-amber-400/90 leading-relaxed">
            İpucu: Uygulama kapalıyken bile kilit ekranı alarmı almak için yukarıdaki{' '}
            <strong>iPhone Takvimine Ekle</strong> butonunu kullanabilir veya siteyi Safari&apos;de{' '}
            <strong>Paylaş → Ana Ekrana Ekle</strong> ile kurabilirsin.
          </p>
        )}
        {notifyPermission === 'denied' && (
          <p className="text-[11px] text-rose-400">
            Tarayıcı bildirim izni engellenmiş — uygulama içi sesli uyarı ve iPhone Takvim alarmları
            sorunsuz çalışmaya devam eder.
          </p>
        )}
      </div>

      {/* Live Breaking Market Developments Feed */}
      <div
        id="anlik-gelismeler"
        className="surface-card rounded-2xl p-4 sm:p-5 space-y-3 border border-rose-500/20"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
              <Radio className="h-4 w-4 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  Anlık Piyasa Gelişmeleri (Son Dakika)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                  CANLI
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Jeopolitik, Fed, tarife, emtia &amp; kripto son dakika başlıkları · Acil gelişmeler otomatik Push atar
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setBreakingOnlyCritical(false)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                !breakingOnlyCritical
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              Tümü ({breakingItems.length})
            </button>
            <button
              type="button"
              onClick={() => setBreakingOnlyCritical(true)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                breakingOnlyCritical
                  ? 'bg-rose-500 text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              🔴 Acil ({breakingItems.filter((i) => i.severity === 'critical').length})
            </button>
          </div>
        </div>

        {breakingLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : (() => {
            const visibleBreaking = breakingOnlyCritical
              ? breakingItems.filter((i) => i.severity === 'critical')
              : breakingItems;
            const displayed = showAllBreaking ? visibleBreaking : visibleBreaking.slice(0, 5);

            if (visibleBreaking.length === 0) {
              return (
                <div className="rounded-xl bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-3.5 py-3 text-xs text-[var(--text-secondary)]">
                  Şu anda filtreye uyan yeni anlık gelişme bulunmuyor. Yeni bir son dakika haberi düştüğünde burada görünür.
                </div>
              );
            }

            return (
              <div className="space-y-2">
                {displayed.map((item) => {
                  const ageMins = Math.max(
                    0,
                    Math.floor((nowMs - new Date(item.publishedAt).getTime()) / 60000)
                  );
                  const relTime =
                    ageMins < 1
                      ? 'Az önce'
                      : ageMins < 60
                        ? `${ageMins} dk önce`
                        : ageMins < 1440
                          ? `${Math.floor(ageMins / 60)} sa önce`
                          : `${Math.floor(ageMins / 1440)} gün önce`;
                  const isCritical = item.severity === 'critical';

                  return (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        'block rounded-xl border px-3 py-2.5 transition-colors group',
                        isCritical
                          ? 'bg-rose-500/8 border-rose-500/25 hover:border-rose-500/50'
                          : 'bg-[var(--bg-surface-alt)]/60 border-[var(--border-subtle)] hover:border-emerald-500/35'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold shrink-0',
                              isCritical
                                ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                : 'bg-amber-500/12 text-amber-500 border-amber-500/25'
                            )}
                          >
                            {isCritical ? '🔴 ACİL' : '⚡ Gelişme'}
                          </span>
                          <span className="rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            {item.category}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] truncate">
                            {item.source}
                          </span>
                        </div>
                        <span className="font-num text-[10px] text-[var(--text-muted)] shrink-0">
                          {relTime} · {formatEventTime(item.publishedAt)}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] leading-snug group-hover:text-emerald-400 transition-colors">
                          {item.titleTr}
                        </p>
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-emerald-400 shrink-0 mt-0.5 transition-colors" />
                      </div>
                    </a>
                  );
                })}

                {visibleBreaking.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllBreaking((prev) => !prev)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 hover:bg-[var(--bg-surface-alt)] py-2 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {showAllBreaking ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        <span>Daha Az Göster</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        <span>Tüm Anlık Gelişmeleri Gör (+{visibleBreaking.length - 5})</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })()}
      </div>

      {/* Filters Panel */}
      <div className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3.5">
        {/* Time Scope Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="inline-flex rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-1 self-start">
            {(
              [
                { id: 'upcoming', label: 'Yaklaşan Haberler' },
                { id: 'released', label: 'Açıklananlar (Son 4 Gün)' },
                { id: 'all', label: 'Tümü' },
              ] as { id: TimeScope; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTimeScope(tab.id);
                  setSelectedDay('all');
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  timeScope === tab.id
                    ? 'bg-emerald-500 text-slate-950 shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Haber ara (NFP, ISM, PCE, CPI)..."
              className="input-base !py-1.5 pl-8 !text-xs w-full"
            />
          </div>
        </div>

        {/* Row 2: Quick Presets + Impact Folder Toggles + Currency Select */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-2.5 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('usd')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer',
                currencyFilter === 'USD' && selectedImpacts.Medium
                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
                  : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              )}
            >
              <span>🇺🇸 Sadece USD</span>
              <span className="font-num text-[10px] opacity-80">({usdRelevantCount})</span>
            </button>

            <button
              type="button"
              onClick={() => applyPreset('high')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer',
                selectedImpacts.High && !selectedImpacts.Medium && !selectedImpacts.Low
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                  : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              )}
            >
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              <span>Kırmızı Klasör</span>
            </button>

            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer',
                currencyFilter === 'ALL' && selectedImpacts.Medium
                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
                  : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              )}
            >
              <span>🌍 Tüm Birimler</span>
            </button>

            <span className="hidden sm:inline text-[var(--border-subtle)] mx-1">|</span>

            {(['High', 'Medium', 'Low'] as EconomicImpact[]).map((imp) => {
              const meta = IMPACT_META[imp];
              const active = selectedImpacts[imp];
              return (
                <button
                  key={imp}
                  type="button"
                  onClick={() => toggleImpact(imp)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer',
                    active
                      ? meta.badgeClass
                      : 'bg-transparent text-[var(--text-muted)] border-[var(--border-subtle)] opacity-55 hover:opacity-85'
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} />
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={currencyFilter}
              onChange={(e) => {
                setCurrencyFilter(e.target.value);
                setSelectedDay('all');
              }}
              aria-label="Para birimi filtresi"
              className="input-base !py-1 !px-2.5 !text-xs w-full sm:w-44"
            >
              <option value="ALL">🌍 Tüm Birimler</option>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} — {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 3: Day Pills */}
        {availableDays.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1">
            <button
              type="button"
              onClick={() => setSelectedDay('all')}
              className={cn(
                'shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer',
                selectedDay === 'all'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                  : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              )}
            >
              Tüm Günler ({filteredEvents.length})
            </button>
            {availableDays.map(([dayKey, info]) => {
              const isToday = dayKey === todayKey;
              const active = selectedDay === dayKey;
              return (
                <button
                  key={dayKey}
                  type="button"
                  onClick={() => setSelectedDay(dayKey)}
                  className={cn(
                    'shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer',
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                      : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {info.hasHigh && (
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        active ? 'bg-slate-950' : 'bg-rose-500'
                      )}
                    />
                  )}
                  <span>{isToday ? 'Bugün' : formatDayShort(dayKey)}</span>
                  <span className="font-num text-[10px] opacity-75">({info.count})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Calendar Event List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="surface-card rounded-2xl p-6 text-center space-y-3">
          <AlertTriangle className="h-8 w-8 text-amber-400 mx-auto" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">{error}</p>
          <Button size="sm" onClick={() => fetchCalendar()}>
            Tekrar Dene
          </Button>
        </div>
      ) : groupedByDay.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Seçili filtrelere uygun ekonomik haber bulunamadı.
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Diğer para birimlerini veya &quot;Tümü&quot; görünümünü seçerek tüm haberleri görebilirsin.
          </p>
          <div className="pt-2 flex items-center justify-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setTimeScope('all');
                applyPreset('all');
              }}
            >
              Tüm Haberleri Göster
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDay.map(([dayKey, dayEvents]) => {
            const isToday = dayKey === todayKey;
            const highCount = dayEvents.filter((e) => e.impact === 'High').length;

            return (
              <section key={dayKey} className="surface-card rounded-2xl overflow-hidden">
                {/* Day Header */}
                <div className="px-4 py-3 bg-[var(--bg-surface-alt)]/80 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] capitalize truncate">
                      {formatDayHeader(dayKey)}
                    </h2>
                    {isToday && (
                      <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                        BUGÜN
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {highCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/12 border border-rose-500/25 px-2 py-0.5 text-[10px] font-semibold text-rose-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                        {highCount} Kritik
                      </span>
                    )}
                    <span className="text-[11px] text-[var(--text-muted)] font-num">
                      {dayEvents.length} haber
                    </span>
                  </div>
                </div>

                {/* Desktop Table Header */}
                <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2 text-[11px] font-semibold text-[var(--text-muted)] border-b border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]">
                  <div className="col-span-1">Saat</div>
                  <div className="col-span-1">Birim</div>
                  <div className="col-span-2">Etki</div>
                  <div className="col-span-5">Ekonomik Veri / Haber</div>
                  <div className="col-span-1 text-right">Gerçekleşen</div>
                  <div className="col-span-1 text-right">Beklenti</div>
                  <div className="col-span-1 text-right">Önceki</div>
                </div>

                {/* Event Rows */}
                <div className="divide-y divide-[var(--border-subtle)]/70">
                  {dayEvents.map((ev) => {
                    const meta = IMPACT_META[ev.impact];
                    const currency = CURRENCY_MAP[ev.country];
                    const translated = translateEvent(ev.title);
                    const isUpcoming = new Date(ev.date).getTime() > nowMs;
                    const isNext = ev.id === nextUpcomingGlobalId;
                    const isExpanded = expandedId === ev.id;
                    const hasDetail =
                      isUpcoming ||
                      Boolean(translated.note) ||
                      translated.trTitle !== ev.title ||
                      Boolean(ev.period);
                    const actualColor = getActualColorClass(ev);

                    return (
                      <div
                        key={ev.id}
                        className={cn(
                          'transition-colors',
                          isNext && 'bg-emerald-500/[0.06]',
                          hasDetail && 'hover:bg-[var(--bg-hover)]/60'
                        )}
                      >
                        {/* Desktop Row */}
                        <button
                          type="button"
                          onClick={() => hasDetail && setExpandedId(isExpanded ? null : ev.id)}
                          className={cn(
                            'hidden md:grid md:grid-cols-12 gap-3 px-4 py-3 w-full text-left items-center',
                            hasDetail ? 'cursor-pointer' : 'cursor-default'
                          )}
                        >
                          <div className="col-span-1 font-num text-xs font-semibold text-[var(--text-secondary)]">
                            {formatEventTime(ev.date)}
                          </div>
                          <div className="col-span-1 flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                            <span aria-hidden>{currency?.flag || '🌐'}</span>
                            <span>{ev.country}</span>
                          </div>
                          <div className="col-span-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold',
                                meta.badgeClass
                              )}
                            >
                              <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                              {meta.shortLabel}
                            </span>
                          </div>
                          <div className="col-span-5 min-w-0 flex items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {translated.trTitle}
                            </span>
                            {isNext && (
                              <span className="shrink-0 rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                                Sıradaki
                              </span>
                            )}
                            {hasDetail &&
                              (isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0 ml-auto" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0 ml-auto" />
                              ))}
                          </div>
                          <div className={cn('col-span-1 text-right font-num text-xs font-bold', actualColor)}>
                            {ev.actual || '—'}
                          </div>
                          <div className="col-span-1 text-right font-num text-xs font-semibold text-[var(--text-primary)]">
                            {ev.forecast || '—'}
                          </div>
                          <div className="col-span-1 text-right font-num text-xs text-[var(--text-muted)]">
                            {ev.previous || '—'}
                          </div>
                        </button>

                        {/* Mobile Card Row */}
                        <button
                          type="button"
                          onClick={() => hasDetail && setExpandedId(isExpanded ? null : ev.id)}
                          className="md:hidden w-full text-left flex items-stretch active:bg-[var(--bg-hover)]/60"
                        >
                          <div className={cn('w-1 shrink-0', meta.stripClass)} />
                          <div className="flex-1 p-3 space-y-2 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-num text-xs font-bold text-[var(--text-primary)]">
                                  {formatEventTime(ev.date)}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
                                  <span aria-hidden>{currency?.flag || '🌐'}</span>
                                  {ev.country}
                                </span>
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold',
                                    meta.badgeClass
                                  )}
                                >
                                  <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                                  {meta.shortLabel}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {isNext && (
                                  <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                                    Sıradaki
                                  </span>
                                )}
                                {hasDetail &&
                                  (isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                                  ))}
                              </div>
                            </div>

                            <p className="text-[13px] font-semibold text-[var(--text-primary)] leading-snug">
                              {translated.trTitle}
                            </p>

                            {(ev.actual || ev.forecast || ev.previous) && (
                              <div className="grid grid-cols-3 gap-2 rounded-lg bg-[var(--bg-surface-alt)]/75 border border-[var(--border-subtle)]/80 px-2.5 py-1.5 text-[11px]">
                                <div>
                                  <span className="text-[10px] text-[var(--text-muted)] block">
                                    Gerçekleşen
                                  </span>
                                  <span className={cn('font-num font-bold', actualColor)}>
                                    {ev.actual || '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-[var(--text-muted)] block">
                                    Beklenti
                                  </span>
                                  <span className="font-num font-semibold text-[var(--text-primary)]">
                                    {ev.forecast || '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-[var(--text-muted)] block">
                                    Önceki
                                  </span>
                                  <span className="font-num text-[var(--text-secondary)]">
                                    {ev.previous || '—'}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        </button>

                        {/* Expanded Trading Impact Insight */}
                        {isExpanded && hasDetail && (
                          <div className="px-4 pb-3.5 pt-1 md:pl-16">
                            <div className="rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3 space-y-1.5 text-xs">
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                                {translated.trTitle !== ev.title && (
                                  <span>
                                    Orijinal:{' '}
                                    <span className="font-medium text-[var(--text-secondary)]">
                                      {ev.title}
                                    </span>
                                  </span>
                                )}
                                {ev.period && (
                                  <span>
                                    Dönem:{' '}
                                    <span className="font-medium text-[var(--text-secondary)]">
                                      {ev.period}
                                    </span>
                                  </span>
                                )}
                              </div>
                              {translated.note && (
                                <div className="flex items-start gap-2 text-[var(--text-secondary)] leading-relaxed">
                                  <Info className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                  <span>{translated.note}</span>
                                </div>
                              )}
                              {isUpcoming && (
                                <div className="pt-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      downloadCalendarIcs(
                                        [ev],
                                        alertSettings.leadMinutes,
                                        `chartlog-${ev.country.toLowerCase()}-alarm.ics`
                                      );
                                      toast.success(
                                        'Takvim alarmı indirildi',
                                        `${translated.trTitle} için ${alertSettings.leadMinutes} dk önceden hatırlatıcı hazır.`
                                      );
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                                  >
                                    <CalendarPlus className="h-3.5 w-3.5" />
                                    <span>
                                      Bu Habere Alarm Kur ({alertSettings.leadMinutes} dk önce · iPhone Takvim)
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
