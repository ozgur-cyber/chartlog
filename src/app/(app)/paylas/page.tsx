'use client';

import React, { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  Download,
  EyeOff,
  Eye,
  Share2,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Award,
  Activity,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { buildEquityCurve, buildStrategyStats, computeDashboardMetrics } from '@/lib/calculations';
import { cn, formatPercent, formatRR, formatUSD } from '@/lib/format';
import { Button, Card, FieldLabel } from '@/components/ui/Primitives';

type PeriodKey = 'daily' | 'weekly' | 'monthly' | 'all';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  daily: 'Günlük Performans',
  weekly: 'Haftalık Performans',
  monthly: 'Aylık Performans',
  all: 'Tüm Zamanlar',
};

export default function SharePerformanceCardPage() {
  const { profile } = useAuth();
  const { accounts, filteredTradesByAccount, selectedAccountId } = useData();
  const toast = useToast();
  const cardRef = useRef<HTMLDivElement>(null);

  const [period, setPeriod] = useState<PeriodKey>('monthly');
  const [privacyMode, setPrivacyMode] = useState<boolean>(true);
  const [showUsername, setShowUsername] = useState<boolean>(true);
  const [showSparkline, setShowSparkline] = useState<boolean>(true);
  const [downloading, setDownloading] = useState(false);

  const periodTrades = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    if (period === 'daily') {
      start.setHours(0, 0, 0, 0);
    } else if (period === 'weekly') {
      start.setDate(now.getDate() - 7);
    } else if (period === 'monthly') {
      start.setDate(now.getDate() - 30);
    } else {
      return filteredTradesByAccount;
    }
    return filteredTradesByAccount.filter((t) => new Date(t.exitDate || t.entryDate) >= start);
  }, [filteredTradesByAccount, period]);

  const initialBalance = useMemo(() => {
    if (selectedAccountId === 'all') {
      return accounts.reduce((sum, a) => sum + (a.initialBalance || 0), 0);
    }
    return accounts.find((a) => a.id === selectedAccountId)?.initialBalance || 0;
  }, [accounts, selectedAccountId]);

  const metrics = useMemo(
    () => computeDashboardMetrics(periodTrades, accounts, selectedAccountId),
    [periodTrades, accounts, selectedAccountId]
  );

  const totalR = useMemo(() => {
    return Number(
      periodTrades
        .filter((t) => t.status === 'closed' && t.riskReward !== null)
        .reduce((acc, t) => acc + (t.riskReward || 0), 0)
        .toFixed(2)
    );
  }, [periodTrades]);

  const bestStrategy = useMemo(() => {
    const list = buildStrategyStats(periodTrades);
    return list[0] || null;
  }, [periodTrades]);

  const equityPoints = useMemo(() => {
    const curve = buildEquityCurve(periodTrades, initialBalance);
    if (curve.length < 2) return null;
    const values = curve.map((c) => c.equity);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const width = 460;
    const height = 84;
    const pts = curve.map((c, idx) => {
      const x = (idx / (curve.length - 1)) * width;
      const y = height - ((c.equity - min) / range) * (height - 14) - 7;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const linePath = `M ${pts.join(' L ')}`;
    const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;
    return { linePath, areaPath };
  }, [periodTrades, initialBalance]);

  const selectedAccountName =
    selectedAccountId === 'all'
      ? 'Tüm Portföyler'
      : accounts.find((a) => a.id === selectedAccountId)?.name || 'Portföy';

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#070a0f',
      });
      const link = document.createElement('a');
      link.download = `chartlog-performans-${period}${privacyMode ? '-gizli' : ''}.png`;
      link.href = dataUrl;
      link.click();
      toast.success('Performans kartı PNG olarak indirildi');
    } catch {
      toast.error('PNG oluşturulamadı', 'Tarayıcınızda tekrar deneyin.');
    } finally {
      setDownloading(false);
    }
  };

  const isPositive = metrics.totalNetPnl >= 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Share2 className="h-5 w-5 text-emerald-500" />
          Gizlilik Modlu Paylaşılabilir Performans Kartı
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Sosyal medya veya topluluk paylaşımı için USD tutarlarını gizleyebilir, performans özetinizi
          yüksek çözünürlüklü PNG olarak tek tıkla indirebilirsiniz.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Panel */}
        <Card className="lg:col-span-4 space-y-5">
          <div>
            <FieldLabel>Dönem Seçimi</FieldLabel>
            <div className="grid grid-cols-2 gap-2">
              {(['daily', 'weekly', 'monthly', 'all'] as PeriodKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPeriod(key)}
                  className={cn(
                    'rounded-lg px-3 py-2 text-xs font-semibold border transition-colors cursor-pointer',
                    period === key
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                      : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {key === 'daily'
                    ? 'Günlük'
                    : key === 'weekly'
                      ? 'Haftalık'
                      : key === 'monthly'
                        ? 'Aylık'
                        : 'Tümü'}
                </button>
              ))}
            </div>
          </div>

          {/* Privacy Mode Toggle */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {privacyMode ? (
                  <EyeOff className="h-4 w-4 text-emerald-500 shrink-0" />
                ) : (
                  <Eye className="h-4 w-4 text-sky-400 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Tutarı Gizle (Gizlilik Modu)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    USD tutarları gizlenir; yalnızca %, R oranı ve Win Rate görünür.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={privacyMode}
                onClick={() => setPrivacyMode((v) => !v)}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer',
                  privacyMode ? 'bg-emerald-500' : 'bg-[var(--border-strong)]'
                )}
              >
                <span
                  className={cn(
                    'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                    privacyMode ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </button>
            </div>
          </div>

          {/* Display Preferences */}
          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[var(--text-secondary)]">Kullanıcı Adını Göster</span>
              <input
                type="checkbox"
                checked={showUsername}
                onChange={(e) => setShowUsername(e.target.checked)}
                className="accent-emerald-500 h-4 w-4"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[var(--text-secondary)]">Bakiye Eğrisi Grafiğini Göster</span>
              <input
                type="checkbox"
                checked={showSparkline}
                onChange={(e) => setShowSparkline(e.target.checked)}
                className="accent-emerald-500 h-4 w-4"
              />
            </label>
          </div>

          <Button size="lg" loading={downloading} onClick={handleDownloadPng} className="w-full">
            <Download className="h-4 w-4" />
            PNG Olarak İndir
          </Button>
        </Card>

        {/* Shareable Dark Card Preview */}
        <div className="lg:col-span-8 flex flex-col items-center">
          <div
            ref={cardRef}
            className="w-full max-w-[560px] rounded-2xl border border-white/10 p-6 sm:p-7 text-slate-100 shadow-2xl relative overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 88% 12%, rgba(16,185,129,0.14), transparent 46%), linear-gradient(155deg, #0b1017 0%, #070a0f 100%)',
            }}
          >
            {/* Header Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
                    <path
                      d="M4 16.5L9.2 11.2L13 14.4L20 6.5"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M15.8 6.5H20V10.7"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-bold tracking-tight text-white">
                    Chart<span className="text-emerald-400">Log</span>
                  </div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-widest">
                    {PERIOD_LABELS[period]} · {selectedAccountName}
                  </div>
                </div>
              </div>

              {privacyMode ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400">
                  <ShieldCheck className="h-3 w-3" />
                  Gizlilik Modu
                </span>
              ) : (
                <span className="font-mono text-[11px] font-semibold text-slate-400">USD ($)</span>
              )}
            </div>

            {/* Hero Metric */}
            <div className="mt-7 mb-5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {privacyMode ? 'Dönem Yüzde Getirisi' : 'Dönem Net Kâr / Zarar'}
              </p>
              <div className="flex flex-wrap items-baseline gap-3 mt-1.5">
                <span
                  className={cn(
                    'font-num text-4xl sm:text-5xl font-extrabold tracking-tight',
                    isPositive ? 'text-emerald-400' : 'text-rose-400'
                  )}
                >
                  {privacyMode
                    ? formatPercent(metrics.totalReturnPercent, { showSign: true })
                    : formatUSD(metrics.totalNetPnl, { showSign: true })}
                </span>
                {!privacyMode && (
                  <span
                    className={cn(
                      'font-num text-base font-semibold',
                      isPositive ? 'text-emerald-400/80' : 'text-rose-400/80'
                    )}
                  >
                    ({formatPercent(metrics.totalReturnPercent, { showSign: true })})
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400 font-num">
                <span className="inline-flex items-center gap-1">
                  {isPositive ? (
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                  )}
                  Toplam R: <strong className="text-slate-100">{formatRR(totalR)}</strong>
                </span>
                <span>·</span>
                <span>
                  Ort. R:R: <strong className="text-slate-100">{formatRR(metrics.avgRR)}</strong>
                </span>
              </div>
            </div>

            {/* Sparkline */}
            {showSparkline && equityPoints && (
              <div className="my-5 rounded-xl bg-white/[0.025] border border-white/[0.06] px-3 pt-3 pb-1">
                <svg viewBox="0 0 460 84" className="w-full h-20 overflow-visible">
                  <defs>
                    <linearGradient id="shareEqFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={isPositive ? '#10b981' : '#f43f5e'}
                        stopOpacity="0.32"
                      />
                      <stop
                        offset="100%"
                        stopColor={isPositive ? '#10b981' : '#f43f5e'}
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>
                  <path d={equityPoints.areaPath} fill="url(#shareEqFill)" />
                  <path
                    d={equityPoints.linePath}
                    fill="none"
                    stroke={isPositive ? '#10b981' : '#f43f5e'}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}

            {/* 4 Key Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-white/[0.035] border border-white/[0.07] p-3">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Award className="h-3 w-3 text-sky-400" />
                  Win Rate
                </div>
                <p className="font-num text-base font-bold text-white mt-1">
                  %{metrics.winRate.toFixed(1)}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.035] border border-white/[0.07] p-3">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <Activity className="h-3 w-3 text-emerald-400" />
                  Profit Factor
                </div>
                <p className="font-num text-base font-bold text-white mt-1">
                  {metrics.profitFactor >= 99 ? '∞' : metrics.profitFactor.toFixed(2)}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.035] border border-white/[0.07] p-3">
                <div className="text-[10px] text-slate-400">Toplam İşlem</div>
                <p className="font-num text-base font-bold text-white mt-1">
                  {metrics.closedTrades}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.035] border border-white/[0.07] p-3">
                <div className="text-[10px] text-slate-400">Kural Uyumu</div>
                <p className="font-num text-base font-bold text-emerald-400 mt-1">
                  {metrics.avgComplianceScore !== null ? `%${metrics.avgComplianceScore}` : '—'}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-slate-400">
              <div>
                {showUsername && profile && (
                  <span className="font-semibold text-slate-200">@{profile.username}</span>
                )}
                {bestStrategy && (
                  <span className="ml-2 text-slate-400">
                    · En İyi Strateji: <strong className="text-slate-200">{bestStrategy.strategy}</strong>
                  </span>
                )}
              </div>
              <span className="font-num text-[10px] text-slate-500">
                {new Date().toLocaleDateString('tr-TR', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
