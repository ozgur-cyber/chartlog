'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import {
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Award,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  BarChart2,
  Plus,
  CalendarDays,
  Share2,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useData } from '@/context/DataContext';
import {
  buildEmotionStats,
  buildEquityCurve,
  buildStrategyStats,
  buildSymbolStats,
  buildWeekdayStats,
  computeDashboardMetrics,
} from '@/lib/calculations';
import { cn, formatDateTR, formatPercent, formatRR, formatUSD } from '@/lib/format';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { LivePricesStrip } from '@/components/market/LivePricesStrip';
import { MARKET_LABELS } from '@/types';

export default function DashboardPage() {
  const { accounts, filteredTradesByAccount, selectedAccountId, loading } = useData();

  const initialBalance = useMemo(() => {
    if (selectedAccountId === 'all') {
      return accounts.reduce((sum, a) => sum + (a.initialBalance || 0), 0);
    }
    return accounts.find((a) => a.id === selectedAccountId)?.initialBalance || 0;
  }, [accounts, selectedAccountId]);

  const metrics = useMemo(
    () => computeDashboardMetrics(filteredTradesByAccount, accounts, selectedAccountId),
    [filteredTradesByAccount, accounts, selectedAccountId]
  );

  const equityData = useMemo(
    () => buildEquityCurve(filteredTradesByAccount, initialBalance),
    [filteredTradesByAccount, initialBalance]
  );

  const strategyData = useMemo(
    () => buildStrategyStats(filteredTradesByAccount),
    [filteredTradesByAccount]
  );

  const weekdayData = useMemo(
    () => buildWeekdayStats(filteredTradesByAccount),
    [filteredTradesByAccount]
  );

  const symbolStats = useMemo(
    () => buildSymbolStats(filteredTradesByAccount),
    [filteredTradesByAccount]
  );

  const emotionStats = useMemo(
    () => buildEmotionStats(filteredTradesByAccount),
    [filteredTradesByAccount]
  );

  const recentTrades = useMemo(
    () =>
      [...filteredTradesByAccount]
        .sort((a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime())
        .slice(0, 6),
    [filteredTradesByAccount]
  );

  const openTrades = useMemo(
    () => filteredTradesByAccount.filter((t) => t.status === 'open'),
    [filteredTradesByAccount]
  );

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-9 w-36" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Ana Panel ve Performans Analizi
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Tüm metrikler USD ($) bazında gerçek zamanlı hesaplanır.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/topluluk">
            <Button variant="secondary" size="sm">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Topluluk
            </Button>
          </Link>
          <Link href="/gunluk-plan">
            <Button variant="secondary" size="sm">
              <ClipboardCheck className="h-3.5 w-3.5 text-emerald-500" />
              Günlük Plan
            </Button>
          </Link>
          <Link href="/koc">
            <Button variant="secondary" size="sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Performans Koçu
            </Button>
          </Link>
          <Link href="/takvim">
            <Button variant="secondary" size="sm">
              <CalendarDays className="h-3.5 w-3.5" />
              P&amp;L Takvimi
            </Button>
          </Link>
          <Link href="/paylas">
            <Button variant="secondary" size="sm">
              <Share2 className="h-3.5 w-3.5" />
              Performans Kartı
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

      {/* Live Global Market Quotes & Open-Trade Live Unrealized P&L */}
      <LivePricesStrip openTrades={openTrades} />

      {/* Empty State if no trades */}
      {filteredTradesByAccount.length === 0 ? (
        <EmptyState
          icon={<BarChart2 className="h-5 w-5" />}
          title="Bu portföyde henüz işlem kaydı yok"
          description="İlk işleminizi manuel olarak ekleyin veya CSV/Excel dosyanızı içe aktararak bakiye eğrinizi ve analitik grafiklerinizi anında oluşturun."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/islemler?yeni=1">
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  İlk İşlemi Ekle
                </Button>
              </Link>
              <Link href="/islemler?iceaktar=1">
                <Button variant="secondary" size="sm">
                  CSV / Excel İçe Aktar
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* KPI Cards Grid (8 Key Metrics) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {/* 1. Net PnL */}
            <Card padding="sm" className="relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Toplam Net Kâr / Zarar</span>
                {metrics.totalNetPnl >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-rose-400" />
                )}
              </div>
              <p
                className={cn(
                  'font-num text-2xl font-bold mt-2 tracking-tight',
                  metrics.totalNetPnl > 0
                    ? 'text-emerald-500'
                    : metrics.totalNetPnl < 0
                      ? 'text-rose-400'
                      : 'text-[var(--text-primary)]'
                )}
              >
                {formatUSD(metrics.totalNetPnl, { showSign: true })}
              </p>
              <div className="flex items-center justify-between mt-2 text-[11px] text-[var(--text-secondary)]">
                <span>Getiri: {formatPercent(metrics.totalReturnPercent, { showSign: true })}</span>
                <span className="text-[var(--text-muted)]">
                  Komisyon: {formatUSD(metrics.totalCommission)}
                </span>
              </div>
            </Card>

            {/* 2. Win Rate */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Kazanma Oranı (Win Rate)</span>
                <Award className="h-4 w-4 text-sky-400" />
              </div>
              <p className="font-num text-2xl font-bold mt-2 text-[var(--text-primary)]">
                {formatPercent(metrics.winRate, { decimals: 1 })}
              </p>
              <div className="mt-2.5">
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, metrics.winRate)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-[var(--text-muted)]">
                  <span className="text-emerald-500 font-medium">{metrics.winningTrades} Kazanç</span>
                  <span className="text-rose-400 font-medium">{metrics.losingTrades} Kayıp</span>
                </div>
              </div>
            </Card>

            {/* 3. Profit Factor */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Profit Factor</span>
                <Activity className="h-4 w-4 text-emerald-500" />
              </div>
              <p
                className={cn(
                  'font-num text-2xl font-bold mt-2',
                  metrics.profitFactor >= 1.5
                    ? 'text-emerald-500'
                    : metrics.profitFactor >= 1
                      ? 'text-amber-400'
                      : 'text-rose-400'
                )}
              >
                {metrics.profitFactor >= 99 ? '∞' : metrics.profitFactor.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
              </p>
              <div className="flex items-center justify-between mt-2 text-[11px] text-[var(--text-muted)]">
                <span>Brüt Kâr: {formatUSD(metrics.grossProfit, { compact: true })}</span>
                <span>Brüt Zarar: {formatUSD(metrics.grossLoss, { compact: true })}</span>
              </div>
            </Card>

            {/* 4. Avg Win vs Avg Loss */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Ort. Kazanç / Ort. Kayıp</span>
                <span className="font-num text-[11px] text-[var(--text-muted)]">
                  {metrics.avgLoss > 0 ? `${(metrics.avgWin / metrics.avgLoss).toFixed(2)}x` : '—'}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 mt-2">
                <span className="font-num text-base font-bold text-emerald-500">
                  +{formatUSD(metrics.avgWin)}
                </span>
                <span className="text-xs text-[var(--text-muted)]">/</span>
                <span className="font-num text-base font-bold text-rose-400">
                  -{formatUSD(metrics.avgLoss)}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden flex">
                {metrics.avgWin + metrics.avgLoss > 0 && (
                  <>
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${(metrics.avgWin / (metrics.avgWin + metrics.avgLoss)) * 100}%` }}
                    />
                    <div
                      className="h-full bg-rose-500"
                      style={{ width: `${(metrics.avgLoss / (metrics.avgWin + metrics.avgLoss)) * 100}%` }}
                    />
                  </>
                )}
              </div>
            </Card>

            {/* 5. Avg R:R */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Ortalama R:R Oranı</span>
                <ArrowUpRight className="h-4 w-4 text-emerald-500" />
              </div>
              <p
                className={cn(
                  'font-num text-2xl font-bold mt-2',
                  metrics.avgRR >= 0 ? 'text-emerald-500' : 'text-rose-400'
                )}
              >
                {formatRR(metrics.avgRR)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-2">
                Gerçekleşen risk/ödül ortalaması
              </p>
            </Card>

            {/* 6. Max Drawdown */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Maksimum Düşüş (Max DD)</span>
                <ShieldAlert className="h-4 w-4 text-rose-400" />
              </div>
              <p className="font-num text-2xl font-bold mt-2 text-rose-400">
                {metrics.maxDrawdownUsd > 0 ? `-${formatUSD(metrics.maxDrawdownUsd)}` : '$0,00'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-2">
                Zirveden düşüş: {formatPercent(metrics.maxDrawdownPercent)}
              </p>
            </Card>

            {/* 7. Total Trades */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Toplam İşlem Sayısı</span>
                <BarChart2 className="h-4 w-4 text-sky-400" />
              </div>
              <p className="font-num text-2xl font-bold mt-2 text-[var(--text-primary)]">
                {metrics.totalTrades}
              </p>
              <div className="flex items-center justify-between mt-2 text-[11px] text-[var(--text-secondary)]">
                <span>{metrics.closedTrades} Kapalı</span>
                <span className="text-amber-400">{metrics.openTrades} Açık Pozisyon</span>
              </div>
            </Card>

            {/* 8. Playbook Compliance & Streak */}
            <Card padding="sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">Kural Uyumu &amp; Seri</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="font-num text-2xl font-bold mt-2 text-[var(--text-primary)]">
                {metrics.avgComplianceScore !== null ? `%${metrics.avgComplianceScore}` : '—'}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-[var(--text-secondary)]">
                <span>Playbook uyumu</span>
                {metrics.currentStreak.count > 0 && (
                  <Badge variant={metrics.currentStreak.type === 'win' ? 'profit' : 'loss'}>
                    {metrics.currentStreak.count}{' '}
                    {metrics.currentStreak.type === 'win' ? 'Kazanç Serisi' : 'Kayıp Serisi'}
                  </Badge>
                )}
              </div>
            </Card>
          </div>

          {/* Main Charts Row: Equity Curve + Weekday P&L */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Equity Curve */}
            <Card className="lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Bakiye Eğrisi (Equity Curve)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Başlangıç bakiyesi ({formatUSD(initialBalance)}) üzerine kümülatif USD değişimi
                  </p>
                </div>
                <Badge variant={metrics.totalNetPnl >= 0 ? 'profit' : 'loss'} className="font-num">
                  Güncel: {formatUSD(initialBalance + metrics.totalNetPnl)}
                </Badge>
              </div>
              <div className="h-72 w-full">
                {equityData.length > 1 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={equityData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="5%"
                            stopColor={metrics.totalNetPnl >= 0 ? '#10b981' : '#f43f5e'}
                            stopOpacity={0.28}
                          />
                          <stop
                            offset="95%"
                            stopColor={metrics.totalNetPnl >= 0 ? '#10b981' : '#f43f5e'}
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                        axisLine={false}
                        tickLine={false}
                        width={68}
                        tickFormatter={(v) => formatUSD(Number(v), { compact: true, decimals: 0 })}
                        domain={['auto', 'auto']}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                        formatter={(value: unknown, name: unknown) => {
                          const num = Number(value);
                          if (name === 'equity') return [formatUSD(num), 'Bakiye'];
                          return [formatUSD(num, { showSign: true }), 'Kümülatif P&L'];
                        }}
                        labelFormatter={(label, payload) => {
                          const item = payload?.[0]?.payload;
                          return item ? `${label} · ${item.symbol}` : String(label);
                        }}
                      />
                      <ReferenceLine y={initialBalance} stroke="var(--border-strong)" strokeDasharray="4 4" />
                      <Area
                        type="monotone"
                        dataKey="equity"
                        stroke={metrics.totalNetPnl >= 0 ? '#10b981' : '#f43f5e'}
                        strokeWidth={2.2}
                        fill="url(#equityGrad)"
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                    Bakiye eğrisi için en az 1 kapalı işlem gereklidir.
                  </div>
                )}
              </div>
            </Card>

            {/* Weekday P&L */}
            <Card className="lg:col-span-4">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Haftanın Günlerine Göre P&amp;L
                </h2>
                <p className="text-xs text-[var(--text-muted)]">Gün bazlı net kâr/zarar dağılımı (USD)</p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdayData} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatUSD(Number(v), { compact: true, decimals: 0 })}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--bg-hover)', opacity: 0.4 }}
                      contentStyle={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [formatUSD(Number(val), { showSign: true }), 'Net P&L']}
                    />
                    <ReferenceLine y={0} stroke="var(--border-strong)" />
                    <Bar dataKey="netPnl" radius={[6, 6, 0, 0]} maxBarSize={36}>
                      {weekdayData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.netPnl >= 0 ? '#10b981' : '#f43f5e'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Second Analytics Row: Strategy Comparison + Emotion Win Rate Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Strategy Comparison */}
            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Strateji Performans Kıyaslaması
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Strateji etiketlerine göre net USD kâr/zarar ve kazanma oranı
                  </p>
                </div>
              </div>

              {strategyData.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-12 text-center">
                  Strateji verisi için kapalı işlem gereklidir.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={strategyData}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatUSD(Number(v), { compact: true, decimals: 0 })}
                      />
                      <YAxis
                        type="category"
                        dataKey="strategy"
                        width={110}
                        tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'var(--bg-hover)', opacity: 0.4 }}
                        contentStyle={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                        formatter={(val: unknown, _name: unknown, props: { payload?: { winRate: number; total: number } }) => [
                          `${formatUSD(Number(val), { showSign: true })} (Win Rate: %${props.payload?.winRate ?? 0}, ${props.payload?.total ?? 0} işlem)`,
                          'Sonuç',
                        ]}
                      />
                      <ReferenceLine x={0} stroke="var(--border-strong)" />
                      <Bar dataKey="netPnl" radius={[0, 6, 6, 0]} maxBarSize={26}>
                        {strategyData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.netPnl >= 0 ? '#10b981' : '#f43f5e'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Emotion / Psychology Win Rate Analysis */}
            <Card className="lg:col-span-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Brain className="h-4 w-4 text-sky-400" />
                    Duygu &amp; Psikoloji Analizi
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Psikolojik durumlara göre kazanma oranı ve net P&amp;L
                  </p>
                </div>
              </div>

              {emotionStats.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-12 text-center">
                  Henüz duygu etiketi içeren kapalı işlem yok.
                </p>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {emotionStats.map((em) => (
                    <div
                      key={em.emotion}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {em.emotion}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            ({em.total} işlem)
                          </span>
                        </div>
                        <span
                          className={cn(
                            'font-num text-xs font-bold',
                            em.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                          )}
                        >
                          {formatUSD(em.netPnl, { showSign: true })}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2.5">
                        <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-hover)] overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              em.winRate >= 50 ? 'bg-emerald-500' : 'bg-rose-500'
                            )}
                            style={{ width: `${em.winRate}%` }}
                          />
                        </div>
                        <span className="font-num text-[11px] font-semibold text-[var(--text-secondary)] w-12 text-right">
                          %{em.winRate}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Third Row: Top Winning & Losing Symbols + Recent Trades */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Top Winners & Losers */}
            <Card className="lg:col-span-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
                En Çok Kazandıran &amp; Kaybettiren Semboller
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-500 mb-2.5 flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    En İyi Semboller
                  </p>
                  {symbolStats.topWinners.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">Kârlı sembol yok</p>
                  ) : (
                    <div className="space-y-2">
                      {symbolStats.topWinners.map((s) => (
                        <div
                          key={s.symbol}
                          className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-3 py-2"
                        >
                          <div>
                            <p className="font-num text-xs font-bold text-[var(--text-primary)]">{s.symbol}</p>
                            <p className="text-[10px] text-[var(--text-muted)]">
                              {s.trades} işlem · %{s.winRate}
                            </p>
                          </div>
                          <span className="font-num text-xs font-semibold text-emerald-500">
                            {formatUSD(s.netPnl, { showSign: true })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-400 mb-2.5 flex items-center gap-1">
                    <ArrowDownRight className="h-3.5 w-3.5" />
                    En Zayıf Semboller
                  </p>
                  {symbolStats.topLosers.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">Zararlı sembol yok</p>
                  ) : (
                    <div className="space-y-2">
                      {symbolStats.topLosers.map((s) => (
                        <div
                          key={s.symbol}
                          className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-3 py-2"
                        >
                          <div>
                            <p className="font-num text-xs font-bold text-[var(--text-primary)]">{s.symbol}</p>
                            <p className="text-[10px] text-[var(--text-muted)]">
                              {s.trades} işlem · %{s.winRate}
                            </p>
                          </div>
                          <span className="font-num text-xs font-semibold text-rose-400">
                            {formatUSD(s.netPnl, { showSign: true })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {/* Recent Trades */}
            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Son İşlemler</h2>
                <Link
                  href="/islemler"
                  className="text-xs font-medium text-emerald-500 hover:text-emerald-400 transition-colors"
                >
                  Tümünü Gör →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] uppercase">
                      <th className="py-2 pr-2 sm:pr-3 font-medium">Sembol</th>
                      <th className="py-2 px-2 sm:px-3 font-medium">Yön</th>
                      <th className="hidden sm:table-cell py-2 px-3 font-medium">Strateji</th>
                      <th className="hidden sm:table-cell py-2 px-3 font-medium">Tarih</th>
                      <th className="py-2 pl-2 sm:pl-3 font-medium text-right">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                    {recentTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-[var(--bg-hover)]/50 transition-colors">
                        <td className="py-2.5 pr-2 sm:pr-3">
                          <div className="font-num font-bold text-[var(--text-primary)]">{t.symbol}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {MARKET_LABELS[t.market]}
                            <span className="sm:hidden"> · {formatDateTR(t.entryDate)}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 sm:px-3">
                          <Badge variant={t.direction === 'long' ? 'profit' : 'loss'}>
                            {t.direction === 'long' ? 'LONG' : 'SHORT'}
                          </Badge>
                        </td>
                        <td className="hidden sm:table-cell py-2.5 px-3 text-[var(--text-secondary)]">
                          {t.strategy || '—'}
                        </td>
                        <td className="hidden sm:table-cell py-2.5 px-3 text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateTR(t.entryDate)}
                        </td>
                        <td className="py-2.5 pl-2 sm:pl-3 text-right whitespace-nowrap">
                          {t.status === 'open' ? (
                            <Badge variant="warning">Açık</Badge>
                          ) : (
                            <span
                              className={cn(
                                'font-num font-semibold',
                                t.netPnl > 0
                                  ? 'text-emerald-500'
                                  : t.netPnl < 0
                                    ? 'text-rose-400'
                                    : 'text-[var(--text-secondary)]'
                              )}
                            >
                              {formatUSD(t.netPnl, { showSign: true })}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
