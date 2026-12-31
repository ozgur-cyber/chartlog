import { getMarketSessionsStatus } from '@/lib/economic-calendar';
import { computeDashboardMetrics } from '@/lib/calculations';
import type { Trade, TradingAccount } from '@/types';

export type CoachPeriod = '7d' | '30d' | '90d' | 'all';

export interface BucketPerformance {
  key: string;
  label: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnl: number;
  avgPnl: number;
}

export interface BiasCoachStats {
  totalWithBias: number;
  alignedCount: number;
  alignedWinRate: number;
  alignedNetPnl: number;
  changedCount: number;
  changedWinRate: number;
  changedNetPnl: number;
  accuracyPct: number;
}

export interface PsychologyCoachStats {
  calmTrades: number;
  calmWinRate: number;
  calmNetPnl: number;
  tiltTrades: number;
  tiltWinRate: number;
  tiltNetPnl: number;
  topTiltEmotion: { name: string; count: number; netPnl: number } | null;
}

export interface ComplianceCoachStats {
  highComplianceCount: number;
  highComplianceWinRate: number;
  highComplianceNetPnl: number;
  lowComplianceCount: number;
  lowComplianceWinRate: number;
  lowComplianceNetPnl: number;
  avgScore: number | null;
}

export interface CoachInsight {
  id: string;
  tone: 'strength' | 'warning' | 'tip';
  badge: string;
  title: string;
  detail: string;
}

export interface CoachReport {
  period: CoachPeriod;
  periodLabel: string;
  totalClosed: number;
  coachScore: number; // 0-100
  gradeLabel: string;
  netPnl: number;
  winRate: number;
  profitFactor: number;
  avgRR: number;
  sessionStats: BucketPerformance[];
  hourWindowStats: BucketPerformance[];
  strategyStats: BucketPerformance[];
  symbolStats: BucketPerformance[];
  biasStats: BiasCoachStats;
  psychologyStats: PsychologyCoachStats;
  complianceStats: ComplianceCoachStats;
  insights: CoachInsight[];
}

const CALM_EMOTIONS = ['planlı', 'sabırlı', 'disiplinli', 'sakin', 'odaklı', 'rahat', 'özgüvenli'];
const TILT_EMOTIONS = [
  'fomo',
  'intikam',
  'stresli',
  'aceleci',
  'açgözlü',
  'panik',
  'korku',
  'öfkeli',
  'sabırsız',
  'tedirgin',
];

function formatUsdShort(val: number): string {
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function classifyTradeSession(isoDate: string): { key: string; label: string } {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return { key: 'other', label: 'Diğer' };
  const state = getMarketSessionsStatus(dt, 'Europe/Istanbul');
  const openIds = new Set(state.sessions.filter((s) => s.isOpen).map((s) => s.id));
  if (openIds.has('london') && openIds.has('newyork')) {
    return { key: 'london-ny', label: 'Londra–NY Çakışması' };
  }
  if (openIds.has('newyork')) return { key: 'newyork', label: 'New York' };
  if (openIds.has('london')) return { key: 'london', label: 'Londra' };
  if (openIds.has('tokyo')) return { key: 'tokyo', label: 'Tokyo (Asya)' };
  if (openIds.has('sydney')) return { key: 'sydney', label: 'Sidney' };
  return { key: 'offhours', label: 'Hafta Sonu / Kripto' };
}

function classifyTrHourWindow(isoDate: string): { key: string; label: string; order: number } {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return { key: '0', label: '00:00–04:00', order: 0 };
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(dt);
  const hour = Number(hourStr) % 24;
  const bucket = Math.floor(hour / 4);
  const labels = [
    '00:00–04:00',
    '04:00–08:00',
    '08:00–12:00',
    '12:00–16:00',
    '16:00–20:00',
    '20:00–00:00',
  ];
  return { key: String(bucket), label: labels[bucket] || '00:00–04:00', order: bucket };
}

function aggregateBuckets(
  items: Array<{ key: string; label: string; trade: Trade }>
): BucketPerformance[] {
  const map = new Map<string, { label: string; trades: Trade[] }>();
  for (const item of items) {
    const existing = map.get(item.key);
    if (existing) {
      existing.trades.push(item.trade);
    } else {
      map.set(item.key, { label: item.label, trades: [item.trade] });
    }
  }

  return Array.from(map.entries()).map(([key, { label, trades }]) => {
    const wins = trades.filter((t) => t.netPnl > 0).length;
    const losses = trades.filter((t) => t.netPnl < 0).length;
    const netPnl = trades.reduce((acc, t) => acc + (t.netPnl || 0), 0);
    return {
      key,
      label,
      trades: trades.length,
      wins,
      losses,
      winRate: trades.length > 0 ? (wins / trades.length) * 100 : 0,
      netPnl,
      avgPnl: trades.length > 0 ? netPnl / trades.length : 0,
    };
  });
}

export function buildCoachReport(
  allTrades: Trade[],
  accounts: TradingAccount[],
  selectedAccountId: string,
  period: CoachPeriod
): CoachReport {
  const nowMs = Date.now();
  const daysMap: Record<CoachPeriod, number | null> = {
    '7d': 7,
    '30d': 30,
    '90d': 90,
    all: null,
  };
  const labelMap: Record<CoachPeriod, string> = {
    '7d': 'Son 7 Gün',
    '30d': 'Son 30 Gün',
    '90d': 'Son 90 Gün',
    all: 'Tüm Zamanlar',
  };

  const days = daysMap[period];
  const cutoffMs = days ? nowMs - days * 86400 * 1000 : 0;

  const periodTrades = allTrades.filter((t) => {
    if (!days) return true;
    return new Date(t.entryDate).getTime() >= cutoffMs;
  });

  const closedTrades = periodTrades.filter((t) => t.status === 'closed');
  const metrics = computeDashboardMetrics(periodTrades, accounts, selectedAccountId);

  // 1) Session stats
  const sessionStats = aggregateBuckets(
    closedTrades.map((trade) => {
      const s = classifyTradeSession(trade.entryDate);
      return { key: s.key, label: s.label, trade };
    })
  ).sort((a, b) => b.netPnl - a.netPnl);

  // 2) Hour window stats (TR timezone)
  const hourMap = new Map<string, BucketPerformance & { order: number }>();
  for (const b of aggregateBuckets(
    closedTrades.map((trade) => {
      const w = classifyTrHourWindow(trade.entryDate);
      return { key: w.key, label: w.label, trade };
    })
  )) {
    hourMap.set(b.key, { ...b, order: Number(b.key) });
  }
  const hourWindowStats = Array.from(hourMap.values()).sort((a, b) => a.order - b.order);

  // 3) Strategy & Symbol stats
  const strategyStats = aggregateBuckets(
    closedTrades.map((trade) => {
      const st = (trade.strategy || 'Etiketsiz').trim() || 'Etiketsiz';
      return { key: st.toLowerCase(), label: st, trade };
    })
  ).sort((a, b) => b.netPnl - a.netPnl);

  const symbolStats = aggregateBuckets(
    closedTrades.map((trade) => {
      const sym = trade.symbol.trim().toUpperCase();
      return { key: sym, label: sym, trade };
    })
  ).sort((a, b) => b.netPnl - a.netPnl);

  // 4) Bias alignment analysis (Öncesi Bias vs Sonrası Bias)
  const biasTrades = closedTrades.filter((t) => Boolean(t.preBias && t.postBias));
  const alignedTrades = biasTrades.filter((t) => t.preBias === t.postBias);
  const changedTrades = biasTrades.filter((t) => t.preBias !== t.postBias);

  const biasStats: BiasCoachStats = {
    totalWithBias: biasTrades.length,
    alignedCount: alignedTrades.length,
    alignedWinRate:
      alignedTrades.length > 0
        ? (alignedTrades.filter((t) => t.netPnl > 0).length / alignedTrades.length) * 100
        : 0,
    alignedNetPnl: alignedTrades.reduce((s, t) => s + t.netPnl, 0),
    changedCount: changedTrades.length,
    changedWinRate:
      changedTrades.length > 0
        ? (changedTrades.filter((t) => t.netPnl > 0).length / changedTrades.length) * 100
        : 0,
    changedNetPnl: changedTrades.reduce((s, t) => s + t.netPnl, 0),
    accuracyPct: biasTrades.length > 0 ? (alignedTrades.length / biasTrades.length) * 100 : 0,
  };

  // 5) Psychology / Emotion cost analysis
  const isCalm = (e: string) => CALM_EMOTIONS.some((k) => e.toLowerCase().includes(k));
  const isTilt = (e: string) => TILT_EMOTIONS.some((k) => e.toLowerCase().includes(k));

  const calmTrades = closedTrades.filter(
    (t) => t.emotions.some(isCalm) && !t.emotions.some(isTilt)
  );
  const tiltTrades = closedTrades.filter((t) => t.emotions.some(isTilt));

  const tiltEmotionMap = new Map<string, { count: number; netPnl: number }>();
  for (const t of tiltTrades) {
    for (const em of t.emotions) {
      if (!isTilt(em)) continue;
      const cur = tiltEmotionMap.get(em) || { count: 0, netPnl: 0 };
      cur.count += 1;
      cur.netPnl += t.netPnl;
      tiltEmotionMap.set(em, cur);
    }
  }
  const topTiltEntry = Array.from(tiltEmotionMap.entries()).sort(
    (a, b) => a[1].netPnl - b[1].netPnl
  )[0];

  const psychologyStats: PsychologyCoachStats = {
    calmTrades: calmTrades.length,
    calmWinRate:
      calmTrades.length > 0
        ? (calmTrades.filter((t) => t.netPnl > 0).length / calmTrades.length) * 100
        : 0,
    calmNetPnl: calmTrades.reduce((s, t) => s + t.netPnl, 0),
    tiltTrades: tiltTrades.length,
    tiltWinRate:
      tiltTrades.length > 0
        ? (tiltTrades.filter((t) => t.netPnl > 0).length / tiltTrades.length) * 100
        : 0,
    tiltNetPnl: tiltTrades.reduce((s, t) => s + t.netPnl, 0),
    topTiltEmotion: topTiltEntry
      ? { name: topTiltEntry[0], count: topTiltEntry[1].count, netPnl: topTiltEntry[1].netPnl }
      : null,
  };

  // 6) Playbook Rule Compliance correlation
  const scoredTrades = closedTrades.filter(
    (t) => typeof t.ruleComplianceScore === 'number' && Number.isFinite(t.ruleComplianceScore)
  );
  const highComp = scoredTrades.filter((t) => (t.ruleComplianceScore ?? 0) >= 80);
  const lowComp = scoredTrades.filter((t) => (t.ruleComplianceScore ?? 0) < 80);

  const complianceStats: ComplianceCoachStats = {
    highComplianceCount: highComp.length,
    highComplianceWinRate:
      highComp.length > 0
        ? (highComp.filter((t) => t.netPnl > 0).length / highComp.length) * 100
        : 0,
    highComplianceNetPnl: highComp.reduce((s, t) => s + t.netPnl, 0),
    lowComplianceCount: lowComp.length,
    lowComplianceWinRate:
      lowComp.length > 0
        ? (lowComp.filter((t) => t.netPnl > 0).length / lowComp.length) * 100
        : 0,
    lowComplianceNetPnl: lowComp.reduce((s, t) => s + t.netPnl, 0),
    avgScore: metrics.avgComplianceScore,
  };

  // 7) Composite Coach Score (0-100)
  let coachScore = 50;
  if (closedTrades.length > 0) {
    const wrScore = Math.min(25, (metrics.winRate / 70) * 25);
    const pfCapped = Number.isFinite(metrics.profitFactor) ? Math.min(3, metrics.profitFactor) : 3;
    const pfScore = Math.min(25, (pfCapped / 2.2) * 25);
    const rrScore = Math.min(20, (Math.max(0, metrics.avgRR) / 2) * 20);
    const discBase =
      complianceStats.avgScore !== null
        ? (complianceStats.avgScore / 100) * 20
        : tiltTrades.length === 0
          ? 15
          : Math.max(4, 18 - (tiltTrades.length / closedTrades.length) * 25);
    const ddPenalty = Math.min(10, metrics.maxDrawdownPercent / 2);
    coachScore = Math.max(15, Math.min(99, Math.round(wrScore + pfScore + rrScore + discBase - ddPenalty + 10)));
  }

  const gradeLabel =
    closedTrades.length === 0
      ? 'Veri Bekleniyor'
      : coachScore >= 85
        ? 'Kurumsal Disiplin'
        : coachScore >= 70
          ? 'Güçlü Performans'
          : coachScore >= 55
            ? 'Gelişime Açık'
            : 'Risk & Disiplin Uyarısı';

  // 8) Actionable Personalized Turkish Coaching Insights
  const insights: CoachInsight[] = [];

  if (closedTrades.length > 0) {
    const bestSession = sessionStats[0];
    if (bestSession && bestSession.netPnl > 0) {
      insights.push({
        id: 'best-session',
        tone: 'strength',
        badge: 'En Güçlü Seans',
        title: `${bestSession.label} seansında öne çıkıyorsun (${formatUsdShort(bestSession.netPnl)})`,
        detail: `${bestSession.trades} işlemde %${bestSession.winRate.toFixed(0)} kazanma oranı yakaladın. Ana odağını bu seansın likidite penceresinde tutman avantajını büyütür.`,
      });
    }

    const worstSession = sessionStats[sessionStats.length - 1];
    if (worstSession && worstSession.key !== bestSession?.key && worstSession.netPnl < 0) {
      insights.push({
        id: 'worst-session',
        tone: 'warning',
        badge: 'Seans Kaçağı',
        title: `${worstSession.label} seansı sana ${formatUsdShort(worstSession.netPnl)} kaybettirdi`,
        detail: `Bu seansta ${worstSession.trades} işlemde kazanma oranın %${worstSession.winRate.toFixed(0)}. Düşük verimli bu saatlerde pozisyon boyutunu yarıya indirmeyi veya işlem açmamayı değerlendir.`,
      });
    }

    if (psychologyStats.tiltTrades > 0 && psychologyStats.tiltNetPnl < 0) {
      const topName = psychologyStats.topTiltEmotion?.name || 'Duygusal';
      insights.push({
        id: 'tilt-cost',
        tone: 'warning',
        badge: 'Psikoloji Maliyeti',
        title: `Duygusal işlemler (${topName}) sana ${formatUsdShort(psychologyStats.tiltNetPnl)} mal oldu`,
        detail: `${psychologyStats.tiltTrades} duygusal işlemde kazanma oranı %${psychologyStats.tiltWinRate.toFixed(0)} iken, sakin/planlı işlemlerde %${psychologyStats.calmWinRate.toFixed(0)} (${formatUsdShort(psychologyStats.calmNetPnl)}). Bu işlemleri elesen net kârın doğrudan artar.`,
      });
    } else if (psychologyStats.calmTrades >= 2 && psychologyStats.calmNetPnl > 0) {
      insights.push({
        id: 'calm-edge',
        tone: 'strength',
        badge: 'Psikolojik Avantaj',
        title: `Planlı ve sabırlı açtığın işlemlerde %${psychologyStats.calmWinRate.toFixed(0)} başarı`,
        detail: `${psychologyStats.calmTrades} planlı işlemden toplam ${formatUsdShort(psychologyStats.calmNetPnl)} net kâr elde ettin. Sabah rutinini koruman bu istikrarı besliyor.`,
      });
    }

    if (biasStats.totalWithBias >= 2) {
      if (biasStats.alignedWinRate > biasStats.changedWinRate && biasStats.alignedNetPnl > 0) {
        insights.push({
          id: 'bias-edge',
          tone: 'strength',
          badge: 'Bias İsabeti',
          title: `Öncesi Bias isabetli olduğunda %${biasStats.alignedWinRate.toFixed(0)} kazanıyorsun`,
          detail: `Bias kayıtlı ${biasStats.totalWithBias} işlemde %${biasStats.accuracyPct.toFixed(0)} isabet sağladın (${formatUsdShort(biasStats.alignedNetPnl)}). İşlem öncesi yön analizini her işlemde doldurmaya devam et.`,
        });
      } else if (biasStats.changedNetPnl < 0) {
        insights.push({
          id: 'bias-flip',
          tone: 'warning',
          badge: 'Bias Sapması',
          title: `Bias'ın sonradan değiştiği işlemler ${formatUsdShort(biasStats.changedNetPnl)} yazdı`,
          detail: `${biasStats.changedCount} işlemde yön beklentin tersine döndü. İşlem öncesi üst zaman dilimi (HTF) yapısını tekrar teyit etmeden giriş yapma.`,
        });
      }
    } else {
      insights.push({
        id: 'bias-tip',
        tone: 'tip',
        badge: 'Koç Önerisi',
        title: 'İşlemlerine Öncesi & Sonrası Bias ekle',
        detail: 'Yeni işlem eklerken Öncesi Bias ve kapanışta Sonrası Bias alanlarını doldurursan, yön okuma isabet oranını USD bazında ölçebilirim.',
      });
    }

    if (strategyStats[0] && strategyStats[0].netPnl > 0) {
      insights.push({
        id: 'best-strategy',
        tone: 'tip',
        badge: 'A+ Kurulum',
        title: `En kârlı stratejin: ${strategyStats[0].label} (${formatUsdShort(strategyStats[0].netPnl)})`,
        detail: `${strategyStats[0].trades} işlemde %${strategyStats[0].winRate.toFixed(0)} kazanma oranı ve işlem başı ortalama ${formatUsdShort(strategyStats[0].avgPnl)}.`,
      });
    }

    if (complianceStats.highComplianceCount >= 2 && complianceStats.lowComplianceCount >= 1) {
      insights.push({
        id: 'compliance-gap',
        tone: complianceStats.highComplianceNetPnl >= complianceStats.lowComplianceNetPnl ? 'strength' : 'tip',
        badge: 'Playbook Etkisi',
        title: `%80+ kural uyumlu işlemlerde %${complianceStats.highComplianceWinRate.toFixed(0)} Win Rate`,
        detail: `Kurallara uyduğun işlemler ${formatUsdShort(complianceStats.highComplianceNetPnl)}, %80 altı uyumda kalanlar ${formatUsdShort(complianceStats.lowComplianceNetPnl)} sonuç verdi.`,
      });
    }
  }

  return {
    period,
    periodLabel: labelMap[period],
    totalClosed: closedTrades.length,
    coachScore,
    gradeLabel,
    netPnl: metrics.totalNetPnl,
    winRate: metrics.winRate,
    profitFactor: metrics.profitFactor,
    avgRR: metrics.avgRR,
    sessionStats,
    hourWindowStats,
    strategyStats,
    symbolStats,
    biasStats,
    psychologyStats,
    complianceStats,
    insights,
  };
}
