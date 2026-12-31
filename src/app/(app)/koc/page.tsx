'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Compass,
  Lightbulb,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { useData } from '@/context/DataContext';
import { buildCoachReport, type CoachPeriod } from '@/lib/coach';
import { cn, formatRR, formatUSD } from '@/lib/format';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/Primitives';

const PERIODS: { id: CoachPeriod; label: string }[] = [
  { id: '7d', label: 'Son 7 Gün' },
  { id: '30d', label: 'Son 30 Gün' },
  { id: '90d', label: 'Son 90 Gün' },
  { id: 'all', label: 'Tümü' },
];

export default function PerformanceCoachPage() {
  const { accounts, filteredTradesByAccount, selectedAccountId, loading } = useData();
  const [period, setPeriod] = useState<CoachPeriod>('all');

  const report = useMemo(
    () => buildCoachReport(filteredTradesByAccount, accounts, selectedAccountId, period),
    [filteredTradesByAccount, accounts, selectedAccountId, period]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Akıllı Performans Koçu
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
              <Sparkles className="h-3 w-3" />
              Otomatik Analiz
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Seans, saat dilimi, strateji, duygu maliyeti ve Bias isabetini gerçek işlemlerinden analiz eder.
          </p>
        </div>

        {/* Period Switcher */}
        <div className="inline-flex rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 self-start sm:self-auto">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                period === p.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {report.totalClosed === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title={`${report.periodLabel} için kapalı işlem bulunamadı`}
          description="Akıllı Performans Koçu'nun seans, saat, duygu ve Bias analizi çıkarabilmesi için bu dönemde kapalı işlemlerin olması gerekir. Farklı bir dönem seçebilir veya yeni işlem ekleyebilirsin."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {period !== 'all' && (
                <Button variant="secondary" size="sm" onClick={() => setPeriod('all')}>
                  Tüm Zamanları Göster
                </Button>
              )}
              <Link href="/islemler?yeni=1">
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Yeni İşlem Ekle
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* Top Coach Score + Core Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 border border-emerald-500/20">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    ChartLog Koç Skoru ({report.periodLabel})
                  </p>
                  <p className="text-sm font-bold text-emerald-500 mt-0.5">{report.gradeLabel}</p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                  <Award className="h-5 w-5" />
                </div>
              </div>

              <div className="flex items-end gap-3">
                <span className="font-num text-4xl sm:text-5xl font-extrabold text-[var(--text-primary)] leading-none">
                  {report.coachScore}
                </span>
                <span className="text-xs text-[var(--text-muted)] pb-1">/ 100 puan</span>
              </div>

              <div className="space-y-1.5">
                <div className="h-2 w-full rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      report.coachScore >= 70
                        ? 'bg-emerald-500'
                        : report.coachScore >= 55
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    )}
                    style={{ width: `${report.coachScore}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 text-[11px]">
                  <div>
                    <span className="text-[var(--text-muted)] block">Net P&amp;L</span>
                    <span
                      className={cn(
                        'font-num font-bold',
                        report.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                      )}
                    >
                      {formatUSD(report.netPnl, { showSign: true })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Win Rate</span>
                    <span className="font-num font-bold text-[var(--text-primary)]">
                      %{report.winRate.toFixed(1)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Ort. R:R</span>
                    <span className="font-num font-bold text-[var(--text-primary)]">
                      {formatRR(report.avgRR)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Actionable Coach Insights */}
            <div className="lg:col-span-8 surface-card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Kişisel Koç Aksiyon Kartları
                  </h2>
                </div>
                <span className="text-[11px] font-num text-[var(--text-muted)]">
                  {report.totalClosed} kapalı işlem analiz edildi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {report.insights.map((ins) => {
                  const toneStyles =
                    ins.tone === 'strength'
                      ? 'bg-emerald-500/8 border-emerald-500/25'
                      : ins.tone === 'warning'
                        ? 'bg-rose-500/8 border-rose-500/25'
                        : 'bg-sky-500/8 border-sky-500/25';
                  const badgeStyles =
                    ins.tone === 'strength'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : ins.tone === 'warning'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-sky-500/15 text-sky-400';

                  return (
                    <div
                      key={ins.id}
                      className={cn('rounded-xl border p-3.5 space-y-1.5', toneStyles)}
                    >
                      <div className="flex items-center gap-1.5">
                        {ins.tone === 'strength' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        ) : ins.tone === 'warning' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        )}
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-[10px] font-bold',
                            badgeStyles
                          )}
                        >
                          {ins.badge}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                        {ins.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {ins.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Session Performance & TR Hour Window Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-emerald-500" />
                  <div>
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      Piyasa Seansına Göre Net Kâr / Zarar
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      DST uyumlu gerçek seans saatlerine göre hesaplanır
                    </p>
                  </div>
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.sessionStats}
                    margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <ReferenceLine y={0} stroke="var(--border-strong)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(value) => [formatUSD(Number(value), { showSign: true }), 'Net P&L']}
                    />
                    <Bar dataKey="netPnl" radius={[6, 6, 0, 0]} maxBarSize={42}>
                      {report.sessionStats.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={entry.netPnl >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {report.sessionStats.map((s) => (
                  <div
                    key={s.key}
                    className="rounded-xl bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {s.label}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] font-num">
                        {s.trades} işlem · %{s.winRate.toFixed(0)} WR
                      </p>
                    </div>
                    <span
                      className={cn(
                        'font-num text-xs font-bold shrink-0',
                        s.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                      )}
                    >
                      {formatUSD(s.netPnl, { showSign: true })}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {/* TR Hour Window Analysis */}
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-sky-400" />
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Günün Saat Dilimlerine Göre Performans (TR Saati)
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Hangi saat aralıklarında en yüksek verimi aldığını gör
                  </p>
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.hourWindowStats}
                    margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <ReferenceLine y={0} stroke="var(--border-strong)" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(value) => [formatUSD(Number(value), { showSign: true }), 'Net P&L']}
                    />
                    <Bar dataKey="netPnl" radius={[6, 6, 0, 0]} maxBarSize={42}>
                      {report.hourWindowStats.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={entry.netPnl >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {report.hourWindowStats.map((h) => (
                  <div
                    key={h.key}
                    className="rounded-xl bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-2.5 py-2"
                  >
                    <p className="font-num text-[11px] font-bold text-[var(--text-primary)]">
                      {h.label}
                    </p>
                    <p
                      className={cn(
                        'font-num text-xs font-bold mt-0.5',
                        h.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                      )}
                    >
                      {formatUSD(h.netPnl, { showSign: true })}
                    </p>
                    <p className="font-num text-[10px] text-[var(--text-muted)]">
                      {h.trades} işlem · %{h.winRate.toFixed(0)} WR
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* 3-Column Deep Diagnostic Cards: Bias Accuracy, Psychology Cost, Rule Compliance */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Bias Accuracy */}
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Öncesi / Sonrası Bias Analizi
                </h3>
              </div>

              {report.biasStats.totalWithBias === 0 ? (
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Henüz hem Öncesi hem Sonrası Bias işaretlenmiş kapalı işlem yok. İşlem eklerken Bias
                  bölümünü doldurduğunda isabet oranın burada görünür.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Genel Bias İsabeti</span>
                    <span className="font-num font-bold text-emerald-500">
                      %{report.biasStats.accuracyPct.toFixed(0)} ({report.biasStats.alignedCount}/
                      {report.biasStats.totalWithBias})
                    </span>
                  </div>
                  <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-emerald-500">Bias İsabetli</p>
                      <p className="text-[10px] text-[var(--text-muted)] font-num">
                        {report.biasStats.alignedCount} işlem · %
                        {report.biasStats.alignedWinRate.toFixed(0)} WR
                      </p>
                    </div>
                    <span className="font-num text-xs font-bold text-emerald-500">
                      {formatUSD(report.biasStats.alignedNetPnl, { showSign: true })}
                    </span>
                  </div>
                  <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 px-3 py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-amber-500">Bias Değişti</p>
                      <p className="text-[10px] text-[var(--text-muted)] font-num">
                        {report.biasStats.changedCount} işlem · %
                        {report.biasStats.changedWinRate.toFixed(0)} WR
                      </p>
                    </div>
                    <span
                      className={cn(
                        'font-num text-xs font-bold',
                        report.biasStats.changedNetPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                      )}
                    >
                      {formatUSD(report.biasStats.changedNetPnl, { showSign: true })}
                    </span>
                  </div>
                </div>
              )}
            </Card>

            {/* Psychology Cost */}
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Psikoloji &amp; Duygu Maliyeti
                </h3>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-emerald-500">Planlı &amp; Sabırlı</p>
                    <p className="text-[10px] text-[var(--text-muted)] font-num">
                      {report.psychologyStats.calmTrades} işlem · %
                      {report.psychologyStats.calmWinRate.toFixed(0)} WR
                    </p>
                  </div>
                  <span
                    className={cn(
                      'font-num text-xs font-bold',
                      report.psychologyStats.calmNetPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                    )}
                  >
                    {formatUSD(report.psychologyStats.calmNetPnl, { showSign: true })}
                  </span>
                </div>

                <div className="rounded-xl bg-rose-500/8 border border-rose-500/20 px-3 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-rose-400">FOMO / Tilt / Stres</p>
                    <p className="text-[10px] text-[var(--text-muted)] font-num">
                      {report.psychologyStats.tiltTrades} işlem · %
                      {report.psychologyStats.tiltWinRate.toFixed(0)} WR
                    </p>
                  </div>
                  <span
                    className={cn(
                      'font-num text-xs font-bold',
                      report.psychologyStats.tiltNetPnl >= 0 ? 'text-emerald-500' : 'text-rose-400'
                    )}
                  >
                    {formatUSD(report.psychologyStats.tiltNetPnl, { showSign: true })}
                  </span>
                </div>

                {report.psychologyStats.topTiltEmotion && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    En maliyetli duygu:{' '}
                    <strong className="text-rose-400">
                      {report.psychologyStats.topTiltEmotion.name}
                    </strong>{' '}
                    ({report.psychologyStats.topTiltEmotion.count} işlem ·{' '}
                    <span className="font-num">
                      {formatUSD(report.psychologyStats.topTiltEmotion.netPnl, { showSign: true })}
                    </span>
                    )
                  </p>
                )}
              </div>
            </Card>

            {/* Rule Compliance Impact */}
            <Card className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Playbook Kural Uyumu Etkisi
                </h3>
              </div>

              {report.complianceStats.avgScore === null ? (
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  İşlemlerine Playbook kuralları bağladığında, kurallara uymanın kâr/zarar üzerindeki
                  net USD etkisi burada görünür.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Ortalama Kural Uyumu</span>
                    <span className="font-num font-bold text-sky-400">
                      %{report.complianceStats.avgScore.toFixed(0)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-emerald-500">%80 ve Üstü Uyum</p>
                      <p className="text-[10px] text-[var(--text-muted)] font-num">
                        {report.complianceStats.highComplianceCount} işlem · %
                        {report.complianceStats.highComplianceWinRate.toFixed(0)} WR
                      </p>
                    </div>
                    <span className="font-num text-xs font-bold text-emerald-500">
                      {formatUSD(report.complianceStats.highComplianceNetPnl, { showSign: true })}
                    </span>
                  </div>
                  <div className="rounded-xl bg-rose-500/8 border border-rose-500/20 px-3 py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-rose-400">%80 Altı Uyum</p>
                      <p className="text-[10px] text-[var(--text-muted)] font-num">
                        {report.complianceStats.lowComplianceCount} işlem · %
                        {report.complianceStats.lowComplianceWinRate.toFixed(0)} WR
                      </p>
                    </div>
                    <span
                      className={cn(
                        'font-num text-xs font-bold',
                        report.complianceStats.lowComplianceNetPnl >= 0
                          ? 'text-emerald-500'
                          : 'text-rose-400'
                      )}
                    >
                      {formatUSD(report.complianceStats.lowComplianceNetPnl, { showSign: true })}
                    </span>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
