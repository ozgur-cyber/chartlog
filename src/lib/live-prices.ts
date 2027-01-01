import { calculateTradeMetrics } from '@/lib/calculations';
import type { Trade } from '@/types';

export interface LiveQuote {
  symbol: string;
  label: string;
  market: 'Kripto' | 'Emtia' | 'Forex' | 'Endeks' | 'ABD Borsası';
  price: number;
  changePct: number;
  high: number | null;
  low: number | null;
  decimals: number;
}

export interface LivePricesResponse {
  ok: boolean;
  updatedAt?: string;
  quotes: LiveQuote[];
  priceMap: Record<string, number>;
}

export const LIVE_PRICES_ENDPOINT =
  'https://chartlog-admin-api-production.up.railway.app/nf/live-prices';

export function normalizePriceSymbol(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s/.-]/g, '');
}

export async function fetchLivePrices(extraSymbols?: string[]): Promise<LivePricesResponse> {
  const uniqueExtras = Array.from(
    new Set((extraSymbols || []).map((s) => s.trim().toUpperCase()).filter(Boolean))
  ).slice(0, 12);

  const query = uniqueExtras.length > 0 ? `?symbols=${encodeURIComponent(uniqueExtras.join(','))}` : '';
  const res = await fetch(`${LIVE_PRICES_ENDPOINT}${query}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Canlı fiyatlar alınamadı (${res.status})`);
  }
  const data = (await res.json()) as LivePricesResponse;
  return {
    ok: Boolean(data.ok),
    updatedAt: data.updatedAt,
    quotes: Array.isArray(data.quotes) ? data.quotes : [],
    priceMap: data.priceMap && typeof data.priceMap === 'object' ? data.priceMap : {},
  };
}

export function lookupLivePrice(
  priceMap: Record<string, number>,
  symbol: string
): number | null {
  const norm = normalizePriceSymbol(symbol);
  if (!norm) return null;
  if (typeof priceMap[norm] === 'number' && Number.isFinite(priceMap[norm])) {
    return priceMap[norm];
  }
  // Try stripping trailing USDT/USD for common crypto aliases
  if (norm.endsWith('USD') && !norm.endsWith('USDT')) {
    const withUsdt = `${norm}T`;
    if (typeof priceMap[withUsdt] === 'number') return priceMap[withUsdt];
  }
  return null;
}

export function computeOpenTradeLivePnl(
  trade: Trade,
  livePrice: number
): {
  livePrice: number;
  unrealizedPnl: number;
  unrealizedPct: number;
  distanceToTpPct: number | null;
  distanceToSlPct: number | null;
} {
  const calc = calculateTradeMetrics({
    market: trade.market,
    symbol: trade.symbol,
    direction: trade.direction,
    entryPrice: trade.entryPrice,
    exitPrice: livePrice,
    quantity: trade.quantity,
    commission: trade.commission || 0,
    stopLoss: trade.stopLoss,
    takeProfit: trade.takeProfit,
    useContractMultiplier: true,
  });

  let distanceToTpPct: number | null = null;
  let distanceToSlPct: number | null = null;
  if (livePrice > 0) {
    if (trade.takeProfit && trade.takeProfit > 0) {
      distanceToTpPct = Number((((trade.takeProfit - livePrice) / livePrice) * 100).toFixed(2));
    }
    if (trade.stopLoss && trade.stopLoss > 0) {
      distanceToSlPct = Number((((trade.stopLoss - livePrice) / livePrice) * 100).toFixed(2));
    }
  }

  return {
    livePrice,
    unrealizedPnl: calc.netPnl,
    unrealizedPct: calc.pnlPercent,
    distanceToTpPct,
    distanceToSlPct,
  };
}

export function formatLivePrice(price: number, decimals = 2): string {
  if (!Number.isFinite(price)) return '—';
  const d = price < 10 && decimals < 3 ? 4 : decimals;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(price);
}
