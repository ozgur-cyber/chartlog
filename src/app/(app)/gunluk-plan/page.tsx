'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  Minus,
  Moon,
  Plus,
  Save,
  ShieldAlert,
  Star,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import {
  createEmptyDailyPlan,
  fetchCloudDailyPlans,
  getLocalDateKey,
  loadLocalDailyPlans,
  MOOD_OPTIONS,
  PREMARKET_CHECKLIST,
  saveCloudDailyPlan,
  saveLocalDailyPlans,
  type DailyPlan,
  type WatchlistEntry,
} from '@/lib/daily-plan';
import { cn, formatUSD } from '@/lib/format';
import { Button, Card } from '@/components/ui/Primitives';
import type { TradeBias } from '@/types';

const QUICK_SYMBOLS = ['XAUUSD', 'BTCUSDT', 'EURUSD', 'NAS100', 'USOIL', 'NVDA'];

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return getLocalDateKey(dt);
}

function formatDateHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function DailyPlanPage() {
  const { profile, isDemoMode } = useAuth();
  const { filteredTradesByAccount } = useData();
  const toast = useToast();

  const uid = profile?.uid || 'demo';
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [plansMap, setPlansMap] = useState<Record<string, DailyPlan>>(() =>
    loadLocalDailyPlans(uid)
  );
  const [saving, setSaving] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);

  // Watchlist form inputs
  const [newSym, setNewSym] = useState('');
  const [newSymBias, setNewSymBias] = useState<TradeBias>('bullish');
  const [newSymLevels, setNewSymLevels] = useState('');

  // Load cloud-synced plans for logged-in users
  useEffect(() => {
    let active = true;
    async function hydrate() {
      const local = loadLocalDailyPlans(uid);
      if (active) setPlansMap(local);
      if (isDemoMode) return;
      const cloud = await fetchCloudDailyPlans();
      if (!active || !cloud) return;
      // Merge: prefer newer updatedAt per dateKey
      const merged: Record<string, DailyPlan> = { ...local };
      for (const [k, cloudPlan] of Object.entries(cloud)) {
        const localPlan = merged[k];
        if (
          !localPlan ||
          new Date(cloudPlan.updatedAt || 0).getTime() >= new Date(localPlan.updatedAt || 0).getTime()
        ) {
          merged[k] = cloudPlan;
        }
      }
      setPlansMap(merged);
      saveLocalDailyPlans(uid, merged);
      setCloudSynced(true);
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [uid, isDemoMode]);

  const currentPlan: DailyPlan = useMemo(
    () => plansMap[selectedDate] || createEmptyDailyPlan(selectedDate),
    [plansMap, selectedDate]
  );

  const updatePlan = (patch: Partial<DailyPlan>) => {
    setPlansMap((prev) => {
      const base = prev[selectedDate] || createEmptyDailyPlan(selectedDate);
      const nextPlan: DailyPlan = {
        ...base,
        ...patch,
        dateKey: selectedDate,
        updatedAt: new Date().toISOString(),
      };
      const nextMap = { ...prev, [selectedDate]: nextPlan };
      saveLocalDailyPlans(uid, nextMap);
      return nextMap;
    });
  };

  const handleSaveCloud = async () => {
    setSaving(true);
    try {
      const nextPlan: DailyPlan = {
        ...currentPlan,
        dateKey: selectedDate,
        updatedAt: new Date().toISOString(),
      };
      const nextMap = { ...plansMap, [selectedDate]: nextPlan };
      setPlansMap(nextMap);
      saveLocalDailyPlans(uid, nextMap);

      if (!isDemoMode) {
        const ok = await saveCloudDailyPlan(selectedDate, nextPlan);
        setCloudSynced(ok);
        toast.success(
          ok ? 'Günlük plan buluta kaydedildi!' : 'Günlük plan cihaza kaydedildi',
          ok
            ? 'iPhone ve bilgisayarında aynı plan otomatik senkronize olacak.'
            : 'İnternet bağlantısı gelince tekrar buluta kaydedebilirsin.'
        );
      } else {
        toast.success('Günlük plan kaydedildi (Demo Modu)');
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleChecklistItem = (id: string) => {
    const exists = currentPlan.checkedIds.includes(id);
    const nextIds = exists
      ? currentPlan.checkedIds.filter((x) => x !== id)
      : [...currentPlan.checkedIds, id];
    updatePlan({ checkedIds: nextIds });
  };

  const handleAddWatchlist = (symbolOverride?: string) => {
    const sym = (symbolOverride ?? newSym).trim().toUpperCase();
    if (!sym) return;
    if (currentPlan.watchlist.some((w) => w.symbol === sym)) {
      toast.info(`${sym} zaten bugünün izleme listesinde.`);
      return;
    }
    const entry: WatchlistEntry = {
      id: `wl-${sym}`,
      symbol: sym,
      bias: newSymBias,
      keyLevels: newSymLevels.trim(),
    };
    updatePlan({ watchlist: [...currentPlan.watchlist, entry] });
    setNewSym('');
    setNewSymLevels('');
  };

  const removeWatchlistItem = (id: string) => {
    updatePlan({ watchlist: currentPlan.watchlist.filter((w) => w.id !== id) });
  };

  // Trades executed on selectedDate
  const dayTrades = useMemo(() => {
    return filteredTradesByAccount.filter((t) => {
      const dt = new Date(t.entryDate);
      if (Number.isNaN(dt.getTime())) return false;
      return getLocalDateKey(dt) === selectedDate;
    });
  }, [filteredTradesByAccount, selectedDate]);

  const dayRealizedPnl = useMemo(
    () => dayTrades.filter((t) => t.status === 'closed').reduce((s, t) => s + t.netPnl, 0),
    [dayTrades]
  );

  const readinessPct = Math.round(
    (currentPlan.checkedIds.length / PREMARKET_CHECKLIST.length) * 100
  );

  const lossLimitBreached =
    currentPlan.maxDailyLossUsd > 0 && dayRealizedPnl <= -Math.abs(currentPlan.maxDailyLossUsd);
  const tradeLimitReached =
    currentPlan.maxTradesPerDay > 0 && dayTrades.length >= currentPlan.maxTradesPerDay;
  const targetReached =
    currentPlan.dailyProfitTargetUsd > 0 && dayRealizedPnl >= currentPlan.dailyProfitTargetUsd;

  // Last 7 days quick selector
  const recentDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => shiftDateKey(todayKey, i - 6));
  }, [todayKey]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Sabah Rutini &amp; Günlük Plan
            </h1>
            {cloudSynced && !isDemoMode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                <Cloud className="h-3 w-3" />
                Bulut Senkronlu
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Seans öncesi hazırlık, günlük bias, kritik seviyeler ve gün sonu disiplin değerlendirmesi.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button size="sm" loading={saving} onClick={handleSaveCloud}>
            <Save className="h-3.5 w-3.5" />
            <span>Planı Kaydet</span>
          </Button>
        </div>
      </div>

      {/* Date Navigation + 7-Day Streak Strip */}
      <Card className="p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftDateKey(d, -1))}
            className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Önceki gün"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="text-center min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] capitalize truncate">
              {formatDateHeading(selectedDate)}
            </p>
            {selectedDate !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="text-[11px] font-semibold text-emerald-500 hover:underline cursor-pointer"
              >
                Bugüne Dön
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftDateKey(d, 1))}
            className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Sonraki gün"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {recentDays.map((dk) => {
            const p = plansMap[dk];
            const doneCount = p?.checkedIds?.length || 0;
            const isSelected = dk === selectedDate;
            const dayNum = dk.slice(8, 10);
            const isFull = doneCount === PREMARKET_CHECKLIST.length;
            return (
              <button
                key={dk}
                type="button"
                onClick={() => setSelectedDate(dk)}
                className={cn(
                  'rounded-xl border py-1.5 px-1 text-center transition-colors cursor-pointer',
                  isSelected
                    ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-bold'
                    : isFull
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                      : 'bg-[var(--bg-surface-alt)]/70 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                <span className="font-num text-xs block">{dayNum}</span>
                <span className="text-[9px] opacity-80 block">
                  {isFull ? '✓' : doneCount > 0 ? `${doneCount}/6` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Auto-Linked Daily Risk Guard Alerts */}
      {(lossLimitBreached || tradeLimitReached || targetReached) && (
        <div
          className={cn(
            'rounded-2xl border px-4 py-3 flex items-start gap-3 text-xs',
            lossLimitBreached
              ? 'bg-rose-500/12 border-rose-500/35 text-rose-300'
              : tradeLimitReached
                ? 'bg-amber-500/12 border-amber-500/35 text-amber-300'
                : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-400'
          )}
        >
          {lossLimitBreached ? (
            <ShieldAlert className="h-4.5 w-4.5 text-rose-400 shrink-0 mt-0.5" />
          ) : tradeLimitReached ? (
            <AlertTriangle className="h-4.5 w-4.5 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-bold">
              {lossLimitBreached
                ? `Günlük Maksimum Zarar Limiti Aşıldı (${formatUSD(dayRealizedPnl)})`
                : tradeLimitReached
                  ? `Günlük İşlem Adedi Limitine Ulaştın (${dayTrades.length}/${currentPlan.maxTradesPerDay})`
                  : `Günlük Kâr Hedefine Ulaştın! (${formatUSD(dayRealizedPnl, { showSign: true })})`}
            </p>
            <p className="text-[11px] opacity-90 mt-0.5">
              {lossLimitBreached
                ? 'Planına sadık kal: Bugünlük ekranı kapatıp intikam işleminden kaçın.'
                : tradeLimitReached
                  ? 'Aşırı işlem (overtrading) riskine karşı bugün yeni işlem açmaman önerilir.'
                  : 'Hedefini yakaladın — kârını korumak için riski düşürebilir veya günü kapatabilirsin.'}
            </p>
          </div>
        </div>
      )}

      {/* Main Grid: Morning Routine Checklist + Bias/Mood/Risk Limits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Pre-Market Checklist */}
        <Card className="lg:col-span-6 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Seans Öncesi Kontrol Listesi
              </h2>
            </div>
            <span
              className={cn(
                'font-num text-xs font-bold px-2 py-0.5 rounded-full border',
                readinessPct === 100
                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                  : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              )}
            >
              %{readinessPct} Hazır
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${readinessPct}%` }}
            />
          </div>

          <div className="space-y-2">
            {PREMARKET_CHECKLIST.map((item) => {
              const checked = currentPlan.checkedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleChecklistItem(item.id)}
                  className={cn(
                    'w-full text-left rounded-xl border p-3 transition-colors flex items-start gap-3 cursor-pointer',
                    checked
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-[var(--bg-surface-alt)]/60 border-[var(--border-subtle)] hover:border-emerald-500/30'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                      checked
                        ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                    )}
                  >
                    {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-xs font-semibold leading-snug',
                        checked
                          ? 'text-emerald-400 line-through decoration-emerald-500/50'
                          : 'text-[var(--text-primary)]'
                      )}
                    >
                      {item.label}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{item.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Right: Daily Bias, Mood & Risk Limits */}
        <div className="lg:col-span-6 space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Günlük Bias, Ruh Hali &amp; Risk Sınırları
              </h2>
            </div>

            {/* Market Bias */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                Genel Piyasa Bias&apos;ı
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'bullish', label: 'Yükseliş', icon: TrendingUp, active: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500' },
                    { id: 'neutral', label: 'Nötr / Yatay', icon: Minus, active: 'bg-sky-500/15 border-sky-500/40 text-sky-400' },
                    { id: 'bearish', label: 'Düşüş', icon: TrendingDown, active: 'bg-rose-500/15 border-rose-500/40 text-rose-400' },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = currentPlan.marketBias === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePlan({ marketBias: opt.id })}
                      className={cn(
                        'rounded-xl border px-2.5 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                        active
                          ? opt.active
                          : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mood Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                Sabah Ruh Hali / Odak
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((m) => {
                  const active = currentPlan.mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updatePlan({ mood: m.id })}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? m.tone
                          : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      )}
                    >
                      <span className="mr-1">{m.emoji}</span>
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Risk Limits */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                  Maks. Zarar ($)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={currentPlan.maxDailyLossUsd}
                  onChange={(e) => updatePlan({ maxDailyLossUsd: Math.max(0, Number(e.target.value) || 0) })}
                  className="input-base !py-1.5 !px-2.5 !text-xs font-num w-full"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                  Kâr Hedefi ($)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={currentPlan.dailyProfitTargetUsd}
                  onChange={(e) =>
                    updatePlan({ dailyProfitTargetUsd: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="input-base !py-1.5 !px-2.5 !text-xs font-num w-full"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                  Maks. İşlem
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={currentPlan.maxTradesPerDay}
                  onChange={(e) =>
                    updatePlan({ maxTradesPerDay: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="input-base !py-1.5 !px-2.5 !text-xs font-num w-full"
                />
              </div>
            </div>

            {/* Morning Plan Note */}
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
                Seans Öncesi Oyun Planı
              </label>
              <textarea
                rows={3}
                value={currentPlan.morningNote}
                onChange={(e) => updatePlan({ morningNote: e.target.value })}
                placeholder="Örn: Londra açılışında XAUUSD 3560 likiditesini süpürürse Long ara; 16:30 USD verisinden önce pozisyon kapat..."
                className="input-base !text-xs w-full resize-y"
              />
            </div>
          </Card>

          {/* Today's Watchlist & Key Levels */}
          <Card className="p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              İzleme Listesi &amp; Kritik Seviyeler
            </h2>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleAddWatchlist(sym)}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-emerald-500 hover:border-emerald-500/35 transition-colors cursor-pointer"
                >
                  + {sym}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newSym}
                onChange={(e) => setNewSym(e.target.value)}
                placeholder="Sembol (XAUUSD)"
                className="input-base !py-1.5 !px-2.5 !text-xs sm:col-span-3 uppercase"
              />
              <select
                value={newSymBias}
                onChange={(e) => setNewSymBias(e.target.value as TradeBias)}
                className="input-base !py-1.5 !px-2 !text-xs sm:col-span-3"
              >
                <option value="bullish">Yükseliş (Long)</option>
                <option value="bearish">Düşüş (Short)</option>
                <option value="neutral">Nötr / Bekle</option>
              </select>
              <input
                type="text"
                value={newSymLevels}
                onChange={(e) => setNewSymLevels(e.target.value)}
                placeholder="Kritik seviyeler (örn. 3550 destek / 3600 direnç)"
                className="input-base !py-1.5 !px-2.5 !text-xs sm:col-span-4"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleAddWatchlist()}
                className="sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Ekle
              </Button>
            </div>

            {currentPlan.watchlist.length > 0 && (
              <div className="space-y-1.5">
                {currentPlan.watchlist.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/70 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          {w.symbol}
                        </span>
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-bold',
                            w.bias === 'bullish'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : w.bias === 'bearish'
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-sky-500/15 text-sky-400'
                          )}
                        >
                          {w.bias === 'bullish'
                            ? 'Yükseliş'
                            : w.bias === 'bearish'
                              ? 'Düşüş'
                              : 'Nötr'}
                        </span>
                      </div>
                      {w.keyLevels && (
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                          {w.keyLevels}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeWatchlistItem(w.id)}
                      className="p-1 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer shrink-0"
                      aria-label="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* End-of-Day Closing Review + Linked Day Trades */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Gün Sonu Kapanış Özeti
              </h2>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-[11px] text-[var(--text-muted)] mr-1">Disiplin:</span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => updatePlan({ eodRating: star })}
                  className="p-0.5 cursor-pointer"
                  aria-label={`${star} yıldız`}
                >
                  <Star
                    className={cn(
                      'h-4 w-4 transition-colors',
                      star <= currentPlan.eodRating
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-[var(--text-muted)]/40'
                    )}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-emerald-500 block mb-1">
                Günün En İyi Kararı
              </label>
              <textarea
                rows={2}
                value={currentPlan.eodBestDecision}
                onChange={(e) => updatePlan({ eodBestDecision: e.target.value })}
                placeholder="Örn: FOMC öncesi açık kârlı işlemi kapatıp kârı korudum..."
                className="input-base !text-xs w-full resize-y"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-rose-400 block mb-1">
                Günün En Büyük Hatası
              </label>
              <textarea
                rows={2}
                value={currentPlan.eodBiggestMistake}
                onChange={(e) => updatePlan({ eodBiggestMistake: e.target.value })}
                placeholder="Örn: İlk stop sonrası aceleyle onay beklemeden tekrar girdim..."
                className="input-base !text-xs w-full resize-y"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">
              Yarına Tek Cümlelik Ders
            </label>
            <input
              type="text"
              value={currentPlan.eodLesson}
              onChange={(e) => updatePlan({ eodLesson: e.target.value })}
              placeholder="Örn: Sadece Londra–NY çakışmasında A+ kurulum bekle."
              className="input-base !text-xs w-full"
            />
          </div>
        </Card>

        {/* Auto-Linked Trades of Selected Day */}
        <Card className="lg:col-span-5 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Bugünün İşlemleri ({dayTrades.length})
              </h2>
            </div>
            <span
              className={cn(
                'font-num text-xs font-bold',
                dayRealizedPnl > 0
                  ? 'text-emerald-500'
                  : dayRealizedPnl < 0
                    ? 'text-rose-400'
                    : 'text-[var(--text-muted)]'
              )}
            >
              {formatUSD(dayRealizedPnl, { showSign: true })}
            </span>
          </div>

          {dayTrades.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 p-4 text-center space-y-2">
              <p className="text-xs text-[var(--text-muted)]">
                Seçili gün için kayıtlı işlem bulunmuyor.
              </p>
              <Link href="/islemler?yeni=1">
                <Button size="xs" variant="secondary">
                  <Plus className="h-3.5 w-3.5" />
                  İşlem Ekle
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
              {dayTrades.map((t) => (
                <Link
                  key={t.id}
                  href="/islemler"
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/70 px-3 py-2 hover:border-emerald-500/35 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded',
                          t.direction === 'long'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-400'
                        )}
                      >
                        {t.direction}
                      </span>
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {t.symbol}
                      </span>
                    </div>
                    <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                      {t.strategy || 'Strateji yok'}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'font-num text-xs font-bold shrink-0',
                      t.status === 'open'
                        ? 'text-sky-400'
                        : t.netPnl >= 0
                          ? 'text-emerald-500'
                          : 'text-rose-400'
                    )}
                  >
                    {t.status === 'open' ? 'AÇIK' : formatUSD(t.netPnl, { showSign: true })}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
