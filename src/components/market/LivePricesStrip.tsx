'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Radio,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  computeOpenTradeLivePnl,
  fetchLivePrices,
  formatLivePrice,
  lookupLivePrice,
  type LiveQuote,
} from '@/lib/live-prices';
import { cn, formatPercent, formatUSD } from '@/lib/format';
import { Skeleton } from '@/components/ui/Primitives';
import type { Trade } from '@/types';

type MarketTab = 'featured' | 'Kripto' | 'Emtia' | 'Forex' | 'Endeks' | 'ABD Borsası';

const FEATURED_SYMBOLS = new Set([
  'BTCUSDT',
  'ETHUSDT',
  'XAUUSD',
  'EURUSD',
  'NAS100',
  'USOIL',
  'DXY',
  'NVDA',
]);

const TABS: { id: MarketTab; label: string }[] = [
  { id: 'featured', label: 'Öne Çıkanlar' },
  { id: 'Kripto', label: 'Kripto' },
  { id: 'Emtia', label: 'Emtia' },
  { id: 'Forex', label: 'Forex' },
  { id: 'Endeks', label: 'Endeks' },
  { id: 'ABD Borsası', label: 'ABD' },
];

interface LivePricesStripProps {
  openTrades: Trade[];
}

export function LivePricesStrip({ openTrades }: LivePricesStripProps) {
  const [quotes, setQuotes] = useState<LiveQuote[]>([]);
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<MarketTab>('featured');

  const openSymbolsKey = useMemo(
    () =>
      Array.from(new Set(openTrades.map((t) => t.symbol.trim().toUpperCase())))
        .sort()
        .join(','),
    [openTrades]
  );

  const loadPrices = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      try {
        const extras = openSymbolsKey ? openSymbolsKey.split(',') : [];
        const data = await fetchLivePrices(extras);
        setQuotes(data.quotes);
        setPriceMap(data.priceMap);
        setUpdatedAt(data.updatedAt || new Date().toISOString());
      } catch {
        // Keep last known quotes silently
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [openSymbolsKey]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const extras = openSymbolsKey ? openSymbolsKey.split(',') : [];
        const data = await fetchLivePrices(extras);
        if (!active) return;
        setQuotes(data.quotes);
        setPriceMap(data.priceMap);
        setUpdatedAt(data.updatedAt || new Date().toISOString());
      } catch {
        // Ignore transient failure
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void loadPrices(false);
      }
    }, 20_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadPrices, openSymbolsKey]);

  const visibleQuotes = useMemo(() => {
    if (tab === 'featured') {
      return quotes.filter((q) => FEATURED_SYMBOLS.has(q.symbol));
    }
    return quotes.filter((q) => q.market === tab);
  }, [quotes, tab]);

  const openTradeRows = useMemo(() => {
    return openTrades.map((trade) => {
      const livePrice = lookupLivePrice(priceMap, trade.symbol);
      const live = livePrice !== null ? computeOpenTradeLivePnl(trade, livePrice) : null;
      return { trade, live };
    });
  }, [openTrades, priceMap]);

  const totalUnrealizedPnl = useMemo(() => {
    let sum = 0;
    let matched = 0;
    for (const row of openTradeRows) {
      if (row.live) {
        sum += row.live.unrealizedPnl;
        matched++;
      }
    }
    return { sum, matched };
  }, [openTradeRows]);

  return (
    <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 shrink-0">
            <Radio className="h-4 w-4 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                Canlı Piyasa Fiyatları &amp; Açık Pozisyon Takibi
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                CANLI
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              20 saniyede bir otomatik güncellenir · Açık işlemlerin anlık USD kâr/zararı canlı hesaplanır
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          {updatedAt && (
            <span className="font-num text-[10px] text-[var(--text-muted)]">
              {new Date(updatedAt).toLocaleTimeString('tr-TR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadPrices(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('h-3 w-3', refreshing && 'animate-spin')} />
            <span>Yenile</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer',
              tab === t.id
                ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Live Quotes Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-18 w-full" />
          ))}
        </div>
      ) : visibleQuotes.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 px-3.5 py-3 text-xs text-[var(--text-muted)]">
          Canlı fiyat verisi yükleniyor veya geçici olarak erişilemedi. Yenile butonunu deneyin.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {visibleQuotes.map((q) => {
            const isUp = q.changePct > 0;
            const isDown = q.changePct < 0;
            return (
              <div
                key={q.symbol}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/70 px-3 py-2.5 min-w-0 hover:border-emerald-500/30 transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {q.symbol}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-0.5 font-num text-[10px] font-bold shrink-0 rounded px-1.5 py-0.5',
                      isUp
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : isDown
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    )}
                  >
                    {isUp ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : isDown ? (
                      <ArrowDownRight className="h-3 w-3" />
                    ) : null}
                    {isUp ? '+' : ''}
                    {q.changePct.toFixed(2)}%
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">{q.label}</p>
                <p className="font-num text-sm font-bold text-[var(--text-primary)] mt-1.5 truncate">
                  {q.market === 'Forex' ? '' : '$'}
                  {formatLivePrice(q.price, q.decimals)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Open Positions Live Unrealized P&L */}
      {openTrades.length > 0 && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Açık Pozisyonlar ({openTrades.length})
              </span>
            </div>
            {totalUnrealizedPnl.matched > 0 && (
              <div
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-num font-bold',
                  totalUnrealizedPnl.sum >= 0
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-500'
                    : 'bg-rose-500/12 border-rose-500/30 text-rose-400'
                )}
              >
                <span>Toplam Anlık K/Z:</span>
                <span>{formatUSD(totalUnrealizedPnl.sum, { showSign: true })}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {openTradeRows.map(({ trade, live }) => {
              const isPos = (live?.unrealizedPnl ?? 0) >= 0;
              return (
                <Link
                  key={trade.id}
                  href="/islemler"
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors',
                    live
                      ? isPos
                        ? 'bg-emerald-500/8 border-emerald-500/25 hover:border-emerald-500/45'
                        : 'bg-rose-500/8 border-rose-500/25 hover:border-rose-500/45'
                      : 'bg-[var(--bg-surface-alt)]/70 border-[var(--border-subtle)] hover:border-emerald-500/30'
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase',
                          trade.direction === 'long'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-rose-500/15 text-rose-400'
                        )}
                      >
                        {trade.direction === 'long' ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {trade.direction === 'long' ? 'Long' : 'Short'}
                      </span>
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {trade.symbol}
                      </span>
                      <span className="font-num text-[10px] text-[var(--text-muted)]">
                        ×{trade.quantity}
                      </span>
                    </div>
                    <p className="font-num text-[11px] text-[var(--text-secondary)] mt-1 truncate">
                      Giriş: {formatLivePrice(trade.entryPrice, trade.market === 'forex' ? 5 : 2)}
                      {live && (
                        <>
                          {' '}
                          →{' '}
                          <span className="font-semibold text-[var(--text-primary)]">
                            Canlı: {formatLivePrice(live.livePrice, trade.market === 'forex' ? 5 : 2)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    {live ? (
                      <>
                        <p
                          className={cn(
                            'font-num text-sm font-bold',
                            isPos ? 'text-emerald-500' : 'text-rose-400'
                          )}
                        >
                          {formatUSD(live.unrealizedPnl, { showSign: true })}
                        </p>
                        <p
                          className={cn(
                            'font-num text-[10px] font-medium',
                            isPos ? 'text-emerald-500/85' : 'text-rose-400/85'
                          )}
                        >
                          {formatPercent(live.unrealizedPct, { showSign: true })}
                        </p>
                      </>
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)]">Canlı fiyat yok</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
