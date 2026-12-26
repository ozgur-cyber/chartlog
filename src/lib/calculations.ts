import type { DashboardMetrics, MarketType, Trade, TradeDirection, TradingAccount } from '@/types';

/**
 * Computes raw gross P&L, net P&L, percentage return, and R:R ratio for a trade.
 * For Forex lots, standard lot = 100,000 units when symbol looks like an FX pair and quantity <= 100,
 * or users can enter raw units directly. We keep calculation transparent and accurate:
 * - For forex with typical lot sizes (e.g. 0.01 - 50), pip/contract value depends on quote currency;
 *   if quote is USD (EURUSD, GBPUSD, XAUUSD handled separately), 1 standard lot = 100,000 units.
 *   To avoid surprising users across arbitrary brokers/contract sizes, we provide a clean helper
 *   that supports standard contract multipliers AND allows overriding net P&L if needed.
 */
export function getContractMultiplier(market: MarketType, symbol: string): number {
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (market === 'forex') {
    // 1 standard FX lot = 100,000 base units (for USD-quoted pairs like EURUSD, GBPUSD, AUDUSD)
    // For JPY pairs (USDJPY), approximate pip value scaling by 1000 / exitPrice handled in caller if needed.
    return 100_000;
  }
  if (market === 'commodities') {
    if (s.includes('XAU') || s.includes('GOLD') || s === 'GC1') return 100; // 100 oz per lot
    if (s.includes('XAG') || s.includes('SILVER')) return 5000;
    if (s.includes('USOIL') || s.includes('WTI') || s.includes('CL1')) return 1000;
    return 1;
  }
  if (market === 'indices') {
    if (s.startsWith('NQ')) return 20; // E-mini Nasdaq-100 ($20/point)
    if (s.startsWith('MNQ')) return 2; // Micro Nasdaq ($2/point)
    if (s.startsWith('ES')) return 50; // E-mini S&P 500 ($50/point)
    if (s.startsWith('MES')) return 5; // Micro S&P 500 ($5/point)
    return 1;
  }
  // Crypto & US Stocks: direct quantity (coins / shares)
  return 1;
}

export interface CalculatedTradeMetrics {
  grossPnl: number;
  netPnl: number;
  pnlPercent: number;
  riskReward: number | null;
  plannedRR: number | null;
}

export function calculateTradeMetrics(params: {
  market: MarketType;
  symbol: string;
  direction: TradeDirection;
  entryPrice: number;
  exitPrice: number | null;
  quantity: number;
  commission: number;
  stopLoss: number | null;
  takeProfit: number | null;
  useContractMultiplier?: boolean;
}): CalculatedTradeMetrics {
  const {
    market,
    symbol,
    direction,
    entryPrice,
    exitPrice,
    quantity,
    commission,
    stopLoss,
    takeProfit,
    useContractMultiplier = true,
  } = params;

  const dirSign = direction === 'long' ? 1 : -1;
  const multiplier = useContractMultiplier ? getContractMultiplier(market, symbol) : 1;

  // Planned R:R based on SL & TP
  let plannedRR: number | null = null;
  if (stopLoss && takeProfit && entryPrice > 0) {
    const riskDist = Math.abs(entryPrice - stopLoss);
    const rewardDist = (takeProfit - entryPrice) * dirSign;
    if (riskDist > 0) {
      plannedRR = Number((rewardDist / riskDist).toFixed(2));
    }
  }

  if (exitPrice === null || !Number.isFinite(exitPrice) || entryPrice <= 0 || quantity <= 0) {
    return {
      grossPnl: 0,
      netPnl: commission ? -Math.abs(commission) : 0,
      pnlPercent: 0,
      riskReward: plannedRR,
      plannedRR,
    };
  }

  const priceDiff = (exitPrice - entryPrice) * dirSign;
  let grossPnl = priceDiff * quantity * multiplier;

  // Adjust non-USD-quoted FX pairs (e.g., USDJPY, USDCAD, USDCHF) to USD
  const cleanSym = symbol.toUpperCase().replace(/[^A-Z]/g, '');
  if (market === 'forex' && useContractMultiplier && cleanSym.startsWith('USD') && exitPrice > 0) {
    grossPnl = grossPnl / exitPrice;
  }

  const safeCommission = Math.abs(commission || 0);
  const netPnl = Number((grossPnl - safeCommission).toFixed(2));

  // Percentage return relative to entry notional (or price move % adjusted by direction)
  const priceMovePercent = ((exitPrice - entryPrice) / entryPrice) * 100 * dirSign;
  const pnlPercent = Number(priceMovePercent.toFixed(2));

  // Realized R multiple if stopLoss is set, otherwise plannedRR
  let riskReward: number | null = plannedRR;
  if (stopLoss && entryPrice > 0) {
    const riskDist = Math.abs(entryPrice - stopLoss);
    if (riskDist > 0) {
      const realizedR = priceDiff / riskDist;
      riskReward = Number(realizedR.toFixed(2));
    }
  }

  return {
    grossPnl: Number(grossPnl.toFixed(2)),
    netPnl,
    pnlPercent,
    riskReward,
    plannedRR,
  };
}

export function computeDashboardMetrics(
  trades: Trade[],
  accounts: TradingAccount[],
  selectedAccountId: string = 'all'
): DashboardMetrics {
  const closed = trades
    .filter((t) => t.status === 'closed')
    .sort((a, b) => new Date(a.exitDate || a.entryDate).getTime() - new Date(b.exitDate || b.entryDate).getTime());
  const open = trades.filter((t) => t.status === 'open');

  const initialCapital =
    selectedAccountId === 'all'
      ? accounts.reduce((sum, a) => sum + (a.initialBalance || 0), 0)
      : accounts.find((a) => a.id === selectedAccountId)?.initialBalance || 0;

  let grossProfit = 0;
  let grossLoss = 0;
  let totalCommission = 0;
  let winningTrades = 0;
  let losingTrades = 0;
  let breakevenTrades = 0;
  let rrSum = 0;
  let rrCount = 0;
  let complianceSum = 0;
  let complianceCount = 0;

  let bestTrade: Trade | null = null;
  let worstTrade: Trade | null = null;

  // Equity & Max Drawdown calculation
  let equity = initialCapital;
  let peakEquity = initialCapital;
  let maxDrawdownUsd = 0;
  let maxDrawdownPercent = 0;

  for (const t of closed) {
    const pnl = t.netPnl || 0;
    totalCommission += Math.abs(t.commission || 0);

    if (pnl > 0.005) {
      winningTrades++;
      grossProfit += pnl;
    } else if (pnl < -0.005) {
      losingTrades++;
      grossLoss += Math.abs(pnl);
    } else {
      breakevenTrades++;
    }

    if (t.riskReward !== null && Number.isFinite(t.riskReward)) {
      rrSum += t.riskReward;
      rrCount++;
    }

    if (t.ruleComplianceScore !== null && Number.isFinite(t.ruleComplianceScore)) {
      complianceSum += t.ruleComplianceScore;
      complianceCount++;
    }

    if (!bestTrade || pnl > bestTrade.netPnl) bestTrade = t;
    if (!worstTrade || pnl < worstTrade.netPnl) worstTrade = t;

    equity += pnl;
    if (equity > peakEquity) {
      peakEquity = equity;
    }
    const ddUsd = peakEquity - equity;
    if (ddUsd > maxDrawdownUsd) {
      maxDrawdownUsd = ddUsd;
      maxDrawdownPercent = peakEquity > 0 ? (ddUsd / peakEquity) * 100 : 0;
    }
  }

  const totalNetPnl = Number((grossProfit - grossLoss).toFixed(2));
  const totalReturnPercent = initialCapital > 0 ? Number(((totalNetPnl / initialCapital) * 100).toFixed(2)) : 0;
  const decisiveTrades = winningTrades + losingTrades;
  const winRate = decisiveTrades > 0 ? Number(((winningTrades / decisiveTrades) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 99.99 : 0;
  const avgWin = winningTrades > 0 ? Number((grossProfit / winningTrades).toFixed(2)) : 0;
  const avgLoss = losingTrades > 0 ? Number((grossLoss / losingTrades).toFixed(2)) : 0;
  const avgRR = rrCount > 0 ? Number((rrSum / rrCount).toFixed(2)) : 0;
  const avgComplianceScore = complianceCount > 0 ? Math.round(complianceSum / complianceCount) : null;

  // Current streak
  let streakType: 'win' | 'loss' | 'none' = 'none';
  let streakCount = 0;
  for (let i = closed.length - 1; i >= 0; i--) {
    const pnl = closed[i].netPnl;
    if (Math.abs(pnl) <= 0.005) continue;
    const tType = pnl > 0 ? 'win' : 'loss';
    if (streakType === 'none') {
      streakType = tType;
      streakCount = 1;
    } else if (streakType === tType) {
      streakCount++;
    } else {
      break;
    }
  }

  return {
    totalNetPnl,
    totalReturnPercent,
    winRate,
    profitFactor,
    avgWin,
    avgLoss,
    avgRR,
    maxDrawdownUsd: Number(maxDrawdownUsd.toFixed(2)),
    maxDrawdownPercent: Number(maxDrawdownPercent.toFixed(2)),
    totalTrades: trades.length,
    closedTrades: closed.length,
    openTrades: open.length,
    winningTrades,
    losingTrades,
    breakevenTrades,
    grossProfit: Number(grossProfit.toFixed(2)),
    grossLoss: Number(grossLoss.toFixed(2)),
    totalCommission: Number(totalCommission.toFixed(2)),
    avgComplianceScore,
    bestTrade,
    worstTrade,
    currentStreak: { type: streakType, count: streakCount },
  };
}

export function buildEquityCurve(
  trades: Trade[],
  initialBalance: number
): Array<{ date: string; label: string; equity: number; cumulativePnl: number; tradePnl: number; symbol: string }> {
  const closed = trades
    .filter((t) => t.status === 'closed')
    .sort((a, b) => new Date(a.exitDate || a.entryDate).getTime() - new Date(b.exitDate || b.entryDate).getTime());

  let cumulativePnl = 0;
  const points: Array<{
    date: string;
    label: string;
    equity: number;
    cumulativePnl: number;
    tradePnl: number;
    symbol: string;
  }> = [];

  if (closed.length > 0) {
    points.push({
      date: closed[0].entryDate,
      label: 'Başlangıç',
      equity: Number(initialBalance.toFixed(2)),
      cumulativePnl: 0,
      tradePnl: 0,
      symbol: 'Başlangıç',
    });
  }

  for (const t of closed) {
    cumulativePnl = Number((cumulativePnl + t.netPnl).toFixed(2));
    const d = new Date(t.exitDate || t.entryDate);
    points.push({
      date: t.exitDate || t.entryDate,
      label: d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' }),
      equity: Number((initialBalance + cumulativePnl).toFixed(2)),
      cumulativePnl,
      tradePnl: t.netPnl,
      symbol: t.symbol,
    });
  }

  return points;
}

export function buildStrategyStats(trades: Trade[]) {
  const map = new Map<string, { strategy: string; netPnl: number; wins: number; losses: number; total: number }>();
  for (const t of trades) {
    if (t.status !== 'closed') continue;
    const key = t.strategy?.trim() || 'Belirtilmemiş';
    const cur = map.get(key) || { strategy: key, netPnl: 0, wins: 0, losses: 0, total: 0 };
    cur.netPnl = Number((cur.netPnl + t.netPnl).toFixed(2));
    cur.total++;
    if (t.netPnl > 0.005) cur.wins++;
    else if (t.netPnl < -0.005) cur.losses++;
    map.set(key, cur);
  }
  return Array.from(map.values())
    .map((item) => ({
      ...item,
      winRate: item.wins + item.losses > 0 ? Number(((item.wins / (item.wins + item.losses)) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.netPnl - a.netPnl);
}

const WEEKDAY_NAMES_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon -> Sun

export function buildWeekdayStats(trades: Trade[]) {
  const buckets = WEEKDAY_ORDER.map((dayIndex) => ({
    dayIndex,
    day: WEEKDAY_NAMES_TR[dayIndex],
    netPnl: 0,
    count: 0,
    wins: 0,
  }));

  for (const t of trades) {
    if (t.status !== 'closed') continue;
    const d = new Date(t.exitDate || t.entryDate);
    if (Number.isNaN(d.getTime())) continue;
    const bucket = buckets.find((b) => b.dayIndex === d.getDay());
    if (!bucket) continue;
    bucket.netPnl = Number((bucket.netPnl + t.netPnl).toFixed(2));
    bucket.count++;
    if (t.netPnl > 0.005) bucket.wins++;
  }

  return buckets;
}

export function buildSymbolStats(trades: Trade[]) {
  const map = new Map<string, { symbol: string; market: MarketType; netPnl: number; trades: number; wins: number }>();
  for (const t of trades) {
    if (t.status !== 'closed') continue;
    const key = t.symbol.toUpperCase();
    const cur = map.get(key) || { symbol: key, market: t.market, netPnl: 0, trades: 0, wins: 0 };
    cur.netPnl = Number((cur.netPnl + t.netPnl).toFixed(2));
    cur.trades++;
    if (t.netPnl > 0.005) cur.wins++;
    map.set(key, cur);
  }

  const all = Array.from(map.values()).map((item) => ({
    ...item,
    winRate: item.trades > 0 ? Number(((item.wins / item.trades) * 100).toFixed(1)) : 0,
  }));

  const topWinners = [...all].filter((s) => s.netPnl > 0).sort((a, b) => b.netPnl - a.netPnl).slice(0, 5);
  const topLosers = [...all].filter((s) => s.netPnl < 0).sort((a, b) => a.netPnl - b.netPnl).slice(0, 5);

  return { topWinners, topLosers, all };
}

export function buildEmotionStats(trades: Trade[]) {
  const map = new Map<string, { emotion: string; netPnl: number; wins: number; losses: number; total: number }>();
  for (const t of trades) {
    if (t.status !== 'closed') continue;
    const emotions = t.emotions && t.emotions.length > 0 ? t.emotions : ['Etiketsiz'];
    for (const em of emotions) {
      const cur = map.get(em) || { emotion: em, netPnl: 0, wins: 0, losses: 0, total: 0 };
      cur.netPnl = Number((cur.netPnl + t.netPnl).toFixed(2));
      cur.total++;
      if (t.netPnl > 0.005) cur.wins++;
      else if (t.netPnl < -0.005) cur.losses++;
      map.set(em, cur);
    }
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      winRate: item.wins + item.losses > 0 ? Number(((item.wins / (item.wins + item.losses)) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}
