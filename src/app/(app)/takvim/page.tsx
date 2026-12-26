'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  TrendingUp,
  TrendingDown,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { useData } from '@/context/DataContext';
import {
  cn,
  formatCompactCalendarUSD,
  formatDateTR,
  formatPrice,
  formatRR,
  formatUSD,
  getDayKey,
} from '@/lib/format';
import { Badge, Button, Card, Modal } from '@/components/ui/Primitives';
import { MARKET_LABELS, type Trade } from '@/types';

const MONTHS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const DAYS_HEADER = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export default function PnLCalendarPage() {
  const { filteredTradesByAccount } = useData();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  // Group closed trades by exitDate (or entryDate) day key
  const tradesByDay = useMemo(() => {
    const map = new Map<string, { netPnl: number; trades: Trade[]; wins: number; losses: number }>();
    for (const t of filteredTradesByAccount) {
      if (t.status !== 'closed') continue;
      const key = getDayKey(t.exitDate || t.entryDate);
      if (!key) continue;
      const cur = map.get(key) || { netPnl: 0, trades: [], wins: 0, losses: 0 };
      cur.netPnl = Number((cur.netPnl + t.netPnl).toFixed(2));
      cur.trades.push(t);
      if (t.netPnl > 0.005) cur.wins++;
      else if (t.netPnl < -0.005) cur.losses++;
      map.set(key, cur);
    }
    return map;
  }, [filteredTradesByAccount]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday-first offset (0 = Mon .. 6 = Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{
      date: Date | null;
      dayNumber: number | null;
      key: string | null;
      data: { netPnl: number; trades: Trade[]; wins: number; losses: number } | null;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ date: null, dayNumber: null, key: null, data: null });
    }

    const pad = (n: number) => String(n).padStart(2, '0');
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${pad(month + 1)}-${pad(d)}`;
      cells.push({
        date: new Date(year, month, d),
        dayNumber: d,
        key,
        data: tradesByDay.get(key) || null,
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ date: null, dayNumber: null, key: null, data: null });
    }

    return cells;
  }, [year, month, tradesByDay]);

  // Monthly summary
  const monthSummary = useMemo(() => {
    let totalPnl = 0;
    let totalTrades = 0;
    let profitDays = 0;
    let lossDays = 0;
    let maxDayAbs = 0;

    for (const c of calendarCells) {
      if (!c.data) continue;
      totalPnl += c.data.netPnl;
      totalTrades += c.data.trades.length;
      if (c.data.netPnl > 0) profitDays++;
      else if (c.data.netPnl < 0) lossDays++;
      if (Math.abs(c.data.netPnl) > maxDayAbs) maxDayAbs = Math.abs(c.data.netPnl);
    }

    return {
      totalPnl: Number(totalPnl.toFixed(2)),
      totalTrades,
      profitDays,
      lossDays,
      maxDayAbs,
    };
  }, [calendarCells]);

  const goPrevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
  };

  const selectedDayData = selectedDayKey ? tradesByDay.get(selectedDayKey) || null : null;
  const todayKey = getDayKey(today.toISOString());

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Aylık Kâr-Zarar Takvimi</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Günlük net USD kâr/zarar performansınızı inceleyin; detay görmek için bir güne dokunun.
          </p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={goToday}>
            Bugün
          </Button>
          <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 flex-1 sm:flex-initial justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              aria-label="Önceki ay"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 sm:px-3 text-xs font-semibold min-w-[104px] sm:min-w-[120px] text-center">
              {MONTHS_TR[month]} {year}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              aria-label="Sonraki ay"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Monthly KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">
            {MONTHS_TR[month]} Net P&amp;L
          </p>
          <p
            className={cn(
              'font-num text-base sm:text-xl font-bold mt-1',
              monthSummary.totalPnl > 0
                ? 'text-emerald-500'
                : monthSummary.totalPnl < 0
                  ? 'text-rose-400'
                  : 'text-[var(--text-primary)]'
            )}
          >
            {formatUSD(monthSummary.totalPnl, { showSign: true })}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">Aylık İşlem</p>
          <p className="font-num text-base sm:text-xl font-bold mt-1">{monthSummary.totalTrades}</p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">Kârlı Günler</p>
          <p className="font-num text-base sm:text-xl font-bold mt-1 text-emerald-500 flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 shrink-0" />
            {monthSummary.profitDays} gün
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">Zararlı Günler</p>
          <p className="font-num text-base sm:text-xl font-bold mt-1 text-rose-400 flex items-center gap-1.5">
            <TrendingDown className="h-4 w-4 shrink-0" />
            {monthSummary.lossDays} gün
          </p>
        </Card>
      </div>

      {/* Fully Responsive Calendar Grid (fits 360px+ mobile screens without horizontal cutoff) */}
      <Card padding="sm" className="!p-2.5 sm:!p-4">
        <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5 sm:mb-2">
          {DAYS_HEADER.map((d) => (
            <div
              key={d}
              className="text-center text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] py-1"
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {calendarCells.map((cell, idx) => {
            if (!cell.dayNumber || !cell.key) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[60px] sm:h-28 rounded-lg sm:rounded-xl bg-[var(--bg-surface-alt)]/35 border border-transparent"
                />
              );
            }

            const hasData = Boolean(cell.data);
            const pnl = cell.data?.netPnl ?? 0;
            const isProfit = hasData && pnl > 0;
            const isLoss = hasData && pnl < 0;
            const isToday = cell.key === todayKey;

            // Dynamic intensity based on relative P&L magnitude
            const ratio =
              monthSummary.maxDayAbs > 0 ? Math.min(1, Math.abs(pnl) / monthSummary.maxDayAbs) : 0;
            const intensityClass = isProfit
              ? ratio > 0.6
                ? 'bg-emerald-500/20 border-emerald-500/40 hover:bg-emerald-500/25'
                : 'bg-emerald-500/10 border-emerald-500/25 hover:bg-emerald-500/15'
              : isLoss
                ? ratio > 0.6
                  ? 'bg-rose-500/20 border-rose-500/40 hover:bg-rose-500/25'
                  : 'bg-rose-500/10 border-rose-500/25 hover:bg-rose-500/15'
                : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]';

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => hasData && setSelectedDayKey(cell.key)}
                className={cn(
                  'min-h-[60px] sm:h-28 rounded-lg sm:rounded-xl border p-1 sm:p-2.5 flex flex-col justify-between text-left transition-all min-w-0',
                  intensityClass,
                  hasData ? 'cursor-pointer active:scale-[0.97]' : 'cursor-default',
                  isToday && 'ring-1 ring-emerald-500/70'
                )}
              >
                <div className="flex items-center justify-between w-full gap-0.5">
                  <span
                    className={cn(
                      'font-num text-[10px] sm:text-xs font-semibold leading-none',
                      isToday
                        ? 'text-emerald-500'
                        : hasData
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                    )}
                  >
                    {cell.dayNumber}
                  </span>
                  {cell.data && (
                    <>
                      <span className="sm:hidden font-num text-[9px] text-[var(--text-muted)] leading-none">
                        {cell.data.trades.length}x
                      </span>
                      <span className="hidden sm:inline text-[10px] font-medium px-1.5 py-0.5 rounded bg-black/20 text-[var(--text-secondary)]">
                        {cell.data.trades.length} işl.
                      </span>
                    </>
                  )}
                </div>

                {cell.data ? (
                  <div className="w-full min-w-0">
                    {/* Mobile compact exact label: never truncates digits */}
                    <p
                      className={cn(
                        'sm:hidden font-num text-[10px] font-bold tracking-tighter leading-tight whitespace-nowrap text-center',
                        isProfit
                          ? 'text-emerald-400'
                          : isLoss
                            ? 'text-rose-400'
                            : 'text-[var(--text-primary)]'
                      )}
                    >
                      {formatCompactCalendarUSD(pnl, true)}
                    </p>
                    {/* Desktop full USD label */}
                    <p
                      className={cn(
                        'hidden sm:block font-num text-sm md:text-[15px] font-bold tracking-tight truncate',
                        isProfit
                          ? 'text-emerald-400'
                          : isLoss
                            ? 'text-rose-400'
                            : 'text-[var(--text-primary)]'
                      )}
                    >
                      {formatUSD(pnl, { showSign: true, decimals: Math.abs(pnl) >= 1000 ? 0 : 2 })}
                    </p>
                    <p className="hidden sm:block text-[10px] text-[var(--text-muted)] mt-0.5">
                      {cell.data.wins}K / {cell.data.losses}Z
                    </p>
                  </div>
                ) : (
                  <span className="text-[10px] text-[var(--text-muted)]/40 text-center sm:text-left">
                    —
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Mobile Active Trading Days List (full exact USD details on narrow screens) */}
      <div className="sm:hidden space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1">
          {MONTHS_TR[month]} İşlem Günleri (Detay için dokunun)
        </h2>
        {calendarCells.filter((c) => c.data && c.key).length === 0 ? (
          <Card padding="sm" className="text-center text-xs text-[var(--text-muted)] py-6">
            Bu ayda henüz kapalı işlem kaydı yok.
          </Card>
        ) : (
          <div className="space-y-2">
            {calendarCells
              .filter((c): c is typeof c & { key: string; data: NonNullable<typeof c.data> } =>
                Boolean(c.data && c.key)
              )
              .reverse()
              .map((cell) => (
                <button
                  key={`agenda-${cell.key}`}
                  type="button"
                  onClick={() => setSelectedDayKey(cell.key)}
                  className="w-full surface-card rounded-xl px-3.5 py-3 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {formatDateTR(cell.key)}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {cell.data.trades.length} işlem · {cell.data.wins} Kazanç / {cell.data.losses}{' '}
                      Kayıp
                    </p>
                  </div>
                  <span
                    className={cn(
                      'font-num text-sm font-bold',
                      cell.data.netPnl > 0
                        ? 'text-emerald-500'
                        : cell.data.netPnl < 0
                          ? 'text-rose-400'
                          : 'text-[var(--text-primary)]'
                    )}
                  >
                    {formatUSD(cell.data.netPnl, { showSign: true })}
                  </span>
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Day Trades Detail Modal */}
      <Modal
        open={Boolean(selectedDayKey)}
        onClose={() => setSelectedDayKey(null)}
        title={
          selectedDayKey
            ? `${formatDateTR(selectedDayKey)} — Günlük İşlem Özeti`
            : 'Günlük İşlemler'
        }
        subtitle={
          selectedDayData
            ? `${selectedDayData.trades.length} kapalı işlem · Net: ${formatUSD(selectedDayData.netPnl, { showSign: true })}`
            : undefined
        }
        size="lg"
      >
        {selectedDayData ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-4 py-3">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Gün Sonu Net Kâr/Zarar</p>
                <p
                  className={cn(
                    'font-num text-xl font-bold mt-0.5',
                    selectedDayData.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                  )}
                >
                  {formatUSD(selectedDayData.netPnl, { showSign: true })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="profit">{selectedDayData.wins} Kazanç</Badge>
                <Badge variant="loss">{selectedDayData.losses} Kayıp</Badge>
              </div>
            </div>

            <div className="space-y-2.5">
              {selectedDayData.trades.map((trade) => (
                <div
                  key={trade.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-num text-sm font-bold">{trade.symbol}</span>
                      <Badge variant={trade.direction === 'long' ? 'profit' : 'loss'}>
                        {trade.direction === 'long' ? 'LONG' : 'SHORT'}
                      </Badge>
                      <Badge variant="neutral">{MARKET_LABELS[trade.market]}</Badge>
                      {trade.strategy && <Badge variant="info">{trade.strategy}</Badge>}
                    </div>
                    <div className="text-right">
                      <span
                        className={cn(
                          'font-num text-sm font-bold',
                          trade.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                        )}
                      >
                        {formatUSD(trade.netPnl, { showSign: true })}
                      </span>
                      {trade.riskReward !== null && (
                        <span className="font-num text-xs text-[var(--text-muted)] ml-2">
                          ({formatRR(trade.riskReward)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-[var(--text-secondary)]">
                    <div>
                      <span className="text-[var(--text-muted)] block text-[10px]">Giriş</span>
                      <span className="font-num">{formatPrice(trade.entryPrice)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[10px]">Çıkış</span>
                      <span className="font-num">{formatPrice(trade.exitPrice)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[10px]">Miktar</span>
                      <span className="font-num">{trade.quantity}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block text-[10px]">Kural Uyumu</span>
                      <span className="font-num">
                        {trade.ruleComplianceScore !== null ? `%${trade.ruleComplianceScore}` : '—'}
                      </span>
                    </div>
                  </div>

                  {(trade.preTradeNotes || trade.postTradeNotes) && (
                    <p className="mt-2.5 text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-2 leading-relaxed">
                      {trade.postTradeNotes || trade.preTradeNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link href="/islemler">
                <Button variant="secondary" size="sm">
                  <ExternalLink className="h-3.5 w-3.5" />
                  İşlem Günlüğünde Aç
                </Button>
              </Link>
              <Link href="/islemler?yeni=1">
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  Yeni İşlem Ekle
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            <CalendarDays className="h-6 w-6 mx-auto mb-2 opacity-60" />
            Bu gün için kayıtlı işlem bulunamadı.
          </div>
        )}
      </Modal>
    </div>
  );
}
