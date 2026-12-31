import * as XLSX from 'xlsx';
import type { MarketType, TradeDirection, TradeStatus } from '@/types';
import type { CommunityTimeframe } from '@/lib/community';

/**
 * Exact, zero-truncation trading number parser.
 * Correctly handles:
 * - US / MT5 / TradingView EN: "50,281.83", "3594.33", "1.05742", "0.00004125"
 * - MT5 mobile space thousands: "3 594.33", "50 281,83"
 * - Turkish / EU format: "50.281,83", "3594,33", "1,05742", "162,744"
 * - Currency / sign prefixes: "$3,594.33", "-$12.50", "−3.50"
 */
export function parseTradingNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;

  let s = String(raw)
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-') // Unicode minus/dash -> ASCII minus
    .replace(/[$€£₺]/g, '')
    .replace(/\b(usd|usdt|usdc|pts|pips|lot|lots)\b/gi, '')
    .replace(/[\s\u00A0\u202F']/g, ''); // Strip spaces, NBSP, thin spaces, Swiss apostrophes

  if (!s) return null;

  // Keep only leading +/- and digits/dots/commas
  const match = s.match(/^[+-]?[\d.,]+/);
  if (!match) return null;
  s = match[0];

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    // Whichever separator appears LAST is the decimal separator
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      // European/Turkish: "50.281,83" -> "50281.83"
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US/UK: "50,281.83" -> "50281.83"
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaCount = (s.match(/,/g) || []).length;
    if (commaCount > 1) {
      // Multiple commas = thousands separators ("1,250,000")
      s = s.replace(/,/g, '');
    } else {
      // Single comma -> decimal separator ("3594,33", "1,05742", "162,744", "0,050")
      s = s.replace(',', '.');
    }
  } else if (hasDot) {
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount > 1) {
      // Multiple dots = thousands separators ("1.250.000")
      s = s.replace(/\./g, '');
    }
  }

  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

/**
 * Formats a numeric price cleanly for input fields without scientific notation or precision loss.
 */
export function formatExactNumberInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  const str = String(value);
  if (!str.includes('e') && !str.includes('E')) return str;
  // Convert scientific notation (e.g. 4.125e-5) to full decimal string
  return value.toFixed(10).replace(/\.?0+$/, '');
}

/**
 * iOS Safari & MetaTrader 5 safe date parser.
 * Supports:
 * - MT5 dot-dates: "2026.12.31 15:46:17" or "2026.12.31 15:46"
 * - ISO / TradingView: "2026-12-31 15:46:17", "2026-12-31T15:46:17Z"
 * - Turkish DD.MM.YYYY HH:mm(:ss) or DD/MM/YYYY HH:mm
 * - Excel serial numbers
 */
export function parseTradingDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y >= 1990 && parsed.y <= 2100) {
      const d = new Date(parsed.y, parsed.m - 1, parsed.d, parsed.H, parsed.M, parsed.S);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
    return null;
  }

  const s = String(raw).trim();
  if (!s) return null;

  // 1) MT5 / ISO YYYY.MM.DD or YYYY-MM-DD or YYYY/MM/DD with optional HH:MM(:SS)
  const ymd = s.match(
    /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/
  );
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    const hour = ymd[4] ? Number(ymd[4]) : 0;
    const min = ymd[5] ? Number(ymd[5]) : 0;
    const sec = ymd[6] ? Number(ymd[6]) : 0;
    const tz = ymd[7];

    if (tz) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(
        hour
      ).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}${tz}`;
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }

    const d = new Date(year, month - 1, day, hour, min, sec);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // 2) Turkish / European DD.MM.YYYY or DD/MM/YYYY with optional HH:MM(:SS)
  const dmy = s.match(
    /^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const hour = dmy[4] ? Number(dmy[4]) : 0;
    const min = dmy[5] ? Number(dmy[5]) : 0;
    const sec = dmy[6] ? Number(dmy[6]) : 0;
    const d = new Date(year, month - 1, day, hour, min, sec);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // 3) Fallback native Date (e.g. "Dec 31, 2026 15:46" from TradingView)
  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

export function cleanExchangeSymbol(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  // Strip TradingView exchange prefixes like OANDA:XAUUSD, BINANCE:BTCUSDT.P, PEPPERSTONE:NAS100
  const noPrefix = trimmed.includes(':') ? trimmed.split(':').pop() || trimmed : trimmed;
  // Strip MT5 broker suffixes like XAUUSDm, XAUUSD.pro, EURUSD.raw, BTCUSDT.P
  const cleaned = noPrefix
    .replace(/\.(P|PRO|RAW|ECN|STD|MIC|C|I|M)$/i, '')
    .replace(/([A-Z]{6})[mci]$/i, '$1')
    .replace(/\//g, '')
    .replace(/[^A-Z0-9!.-]/g, '');
  return cleaned;
}

export function guessMarketTypeFromSymbol(symbol: string): MarketType {
  const s = cleanExchangeSymbol(symbol).replace(/[^A-Z0-9]/g, '');
  if (
    s.endsWith('USDT') ||
    s.endsWith('USDC') ||
    s.endsWith('BUSD') ||
    ['BTC', 'BTCUSD', 'ETH', 'ETHUSD', 'SOL', 'SOLUSD', 'XRP', 'BNB', 'AVAX', 'DOGE'].includes(s)
  ) {
    return 'crypto';
  }
  if (
    s.includes('XAU') ||
    s.includes('XAG') ||
    s.includes('GOLD') ||
    s.includes('SILVER') ||
    s.includes('USOIL') ||
    s.includes('UKOIL') ||
    s.includes('WTI') ||
    s.includes('BRENT') ||
    s.includes('NGAS') ||
    s.startsWith('GC') ||
    s.startsWith('CL') ||
    s.startsWith('SI')
  ) {
    return 'commodities';
  }
  if (
    s.includes('NAS100') ||
    s.includes('US100') ||
    s.includes('USTEC') ||
    s.includes('NDX') ||
    s.includes('SPX') ||
    s.includes('US500') ||
    s.includes('US30') ||
    s.includes('DJI') ||
    s.includes('DAX') ||
    s.includes('GER40') ||
    s.startsWith('NQ') ||
    s.startsWith('MNQ') ||
    s.startsWith('ES') ||
    s.startsWith('MES') ||
    s.startsWith('YM')
  ) {
    return 'indices';
  }
  if (/^(EUR|GBP|USD|JPY|AUD|NZD|CAD|CHF){2}$/.test(s) || s === 'DXY') {
    return 'forex';
  }
  return 'us_stocks';
}

export interface ParsedQuickTrade {
  source: 'metatrader5' | 'tradingview' | 'generic';
  symbol?: string;
  market?: MarketType;
  direction?: TradeDirection;
  status?: TradeStatus;
  timeframe?: CommunityTimeframe;
  entryPrice?: number;
  exitPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  quantity?: number;
  commission?: number;
  netPnl?: number;
  entryDate?: string; // ISO
  exitDate?: string; // ISO
  chartUrl?: string;
  matchedFields: string[];
}

function normalizeTimeframe(raw: string): CommunityTimeframe | undefined {
  const s = raw.trim().toUpperCase();
  if (s === '5' || s === '5M' || s === 'M5') return '5m';
  if (s === '15' || s === '15M' || s === 'M15') return '15m';
  if (s === '60' || s === '1H' || s === 'H1') return '1H';
  if (s === '240' || s === '4H' || s === 'H4') return '4H';
  if (s === '1D' || s === 'D' || s === 'D1' || s === 'DAILY') return '1D';
  if (s === '1W' || s === 'W' || s === 'W1' || s === 'WEEKLY') return '1W';
  return undefined;
}

/**
 * Parses copied text, MT5 position/history rows, MT5 iPhone summaries,
 * TradingView alerts/position text, or TradingView chart URLs into exact structured fields.
 */
export function parseQuickTradeText(rawInput: string): ParsedQuickTrade {
  const text = rawInput.trim();
  const result: ParsedQuickTrade = {
    source: 'generic',
    matchedFields: [],
  };
  if (!text) return result;

  // 0) Detect TradingView URL if present
  const tvUrlMatch = text.match(/https?:\/\/(?:[a-z0-9-]+\.)?tradingview\.com\/[^\s]+/i);
  if (tvUrlMatch) {
    result.source = 'tradingview';
    result.chartUrl = tvUrlMatch[0];
    try {
      const u = new URL(tvUrlMatch[0]);
      const symParam = u.searchParams.get('symbol');
      if (symParam) {
        result.symbol = cleanExchangeSymbol(symParam);
        result.market = guessMarketTypeFromSymbol(result.symbol);
      }
      const intervalParam = u.searchParams.get('interval');
      if (intervalParam) {
        result.timeframe = normalizeTimeframe(intervalParam);
      }
    } catch {
      // Ignore malformed URL
    }
  }

  // 1a) Detect MetaTrader 5 tab-delimited Position/History row copy (exact clipboard format from MT5 Desktop)
  const firstNonEmptyLine =
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.includes('\t')) || '';
  const tabCols = firstNonEmptyLine ? firstNonEmptyLine.split('\t').map((c) => c.trim()) : [];
  const mt5TabTypeIdx = tabCols.findIndex((c) =>
    /^(buy|sell|alış|alis|satış|satis)$/i.test(c)
  );
  const isMt5TabRow =
    tabCols.length >= 6 &&
    mt5TabTypeIdx >= 1 &&
    mt5TabTypeIdx <= 4 &&
    /^\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}/.test(tabCols[0]);

  // 1b) Space-delimited single-line MT5 Position/History row fallback (horizontal spaces only)
  const numToken = '(?:\\d{1,3}(?:[ \\u00A0]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)*)';
  const mt5SpaceRegex = new RegExp(
    `^(\\d{4}\\.\\d{2}\\.\\d{2}[ \\t]+\\d{2}:\\d{2}(?::\\d{2})?)[ \\t]+(?:\\d+[ \\t]+)?([A-Za-z0-9!.:/_-]{2,20})[ \\t]+(buy|sell|alış|alis|satış|satis)[ \\t]+(${numToken})[ \\t]+(${numToken})(?:[ \\t]+(${numToken}))?(?:[ \\t]+(${numToken}))?(?:[ \\t]+(\\d{4}\\.\\d{2}\\.\\d{2}[ \\t]+\\d{2}:\\d{2}(?::\\d{2})?)[ \\t]+(${numToken}))?(?:[ \\t]+([+-]?${numToken})[ \\t]+([+-]?${numToken})[ \\t]+([+-]?${numToken}))?$`,
    'im'
  );
  const mt5RowMatch = !isMt5TabRow ? text.match(mt5SpaceRegex) : null;

  if (isMt5TabRow) {
    result.source = 'metatrader5';
    const d1 = parseTradingDate(tabCols[0]);
    if (d1) result.entryDate = d1;
    // Symbol is right before buy/sell column
    const symCandidate = tabCols[mt5TabTypeIdx - 1];
    if (symCandidate) {
      result.symbol = cleanExchangeSymbol(symCandidate);
      result.market = guessMarketTypeFromSymbol(result.symbol);
    }
    const dirRaw = tabCols[mt5TabTypeIdx].toLowerCase();
    result.direction = dirRaw === 'buy' || dirRaw.startsWith('al') ? 'long' : 'short';

    // After type: Volume, Entry Price, [S/L], [T/P], [Close Time, Exit Price], [Commission, Swap, Profit]
    const rest = tabCols.slice(mt5TabTypeIdx + 1);
    const vol = parseTradingNumber(rest[0]);
    const p1 = parseTradingNumber(rest[1]);
    if (vol !== null && vol > 0) result.quantity = vol;
    if (p1 !== null && p1 > 0) result.entryPrice = p1;

    // Locate second MT5 timestamp (Close Time) if present
    const closeTimeRelIdx = rest.findIndex(
      (c, i) => i >= 2 && /^\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}/.test(c)
    );
    if (closeTimeRelIdx >= 0) {
      if (closeTimeRelIdx >= 3) {
        const sl = parseTradingNumber(rest[2]);
        if (sl !== null && sl > 0) result.stopLoss = sl;
      }
      if (closeTimeRelIdx >= 4) {
        const tp = parseTradingNumber(rest[3]);
        if (tp !== null && tp > 0) result.takeProfit = tp;
      }
      const d2 = parseTradingDate(rest[closeTimeRelIdx]);
      if (d2) result.exitDate = d2;
      const p2 = parseTradingNumber(rest[closeTimeRelIdx + 1]);
      if (p2 !== null && p2 > 0) {
        result.exitPrice = p2;
        result.status = 'closed';
      }
      const tailNums = rest.slice(closeTimeRelIdx + 2).map((c) => parseTradingNumber(c));
      if (tailNums.length >= 3) {
        const comm = tailNums[0];
        const swap = tailNums[1];
        const prof = tailNums[2];
        if (comm !== null) {
          result.commission = Math.abs(comm) + (swap !== null && swap < 0 ? Math.abs(swap) : 0);
        }
        if (prof !== null) result.netPnl = prof;
      } else if (tailNums.length >= 1 && tailNums[tailNums.length - 1] !== null) {
        result.netPnl = tailNums[tailNums.length - 1]!;
      }
    } else {
      const sl = parseTradingNumber(rest[2]);
      const tp = parseTradingNumber(rest[3]);
      if (sl !== null && sl > 0) result.stopLoss = sl;
      if (tp !== null && tp > 0) result.takeProfit = tp;
      result.status = 'open';
    }
  } else if (mt5RowMatch) {
    result.source = 'metatrader5';
    const d1 = parseTradingDate(mt5RowMatch[1]);
    if (d1) result.entryDate = d1;
    result.symbol = cleanExchangeSymbol(mt5RowMatch[2]);
    result.market = guessMarketTypeFromSymbol(result.symbol);
    const dirRaw = mt5RowMatch[3].toLowerCase();
    result.direction = dirRaw === 'buy' || dirRaw.startsWith('al') ? 'long' : 'short';

    const vol = parseTradingNumber(mt5RowMatch[4]);
    const p1 = parseTradingNumber(mt5RowMatch[5]);
    const sl = parseTradingNumber(mt5RowMatch[6]);
    const tp = parseTradingNumber(mt5RowMatch[7]);
    const d2 = mt5RowMatch[8] ? parseTradingDate(mt5RowMatch[8]) : null;
    const p2 = parseTradingNumber(mt5RowMatch[9]);
    const comm = parseTradingNumber(mt5RowMatch[10]);
    const swap = parseTradingNumber(mt5RowMatch[11]);
    const prof = parseTradingNumber(mt5RowMatch[12]);

    if (vol !== null && vol > 0) result.quantity = vol;
    if (p1 !== null && p1 > 0) result.entryPrice = p1;
    if (sl !== null && sl > 0) result.stopLoss = sl;
    if (tp !== null && tp > 0) result.takeProfit = tp;
    if (d2) result.exitDate = d2;
    if (p2 !== null && p2 > 0) {
      result.exitPrice = p2;
      result.status = 'closed';
    } else {
      result.status = 'open';
    }
    if (comm !== null) {
      result.commission = Math.abs(comm) + (swap !== null && swap < 0 ? Math.abs(swap) : 0);
    }
    if (prof !== null) {
      result.netPnl = prof;
    }
  } else {
    // 2) General smart extraction (MT5 iPhone copy, TradingView Position Tool, Alerts, Turkish/English notes)
    if (/\b(mt5|metatrader|s\s*\/\s*l|t\s*\/\s*p|swap|bilet|ticket)\b/i.test(text) || /\d{4}\.\d{2}\.\d{2}/.test(text)) {
      result.source = 'metatrader5';
    } else if (/\b(tradingview|profit\s*level|stop\s*level|oanda:|binance:|pepperstone:|cme_mini:|nasdaq:|fx:)\b/i.test(text)) {
      result.source = 'tradingview';
    }

    // Exchange-prefixed symbol first (e.g. OANDA:XAUUSD, BINANCE:BTCUSDT)
    if (!result.symbol) {
      const exSym = text.match(
        /\b(?:BINANCE|OANDA|FX|FOREXCOM|PEPPERSTONE|TVC|CME_MINI|NASDAQ|NYSE|AMEX|BYBIT|OKX|COINBASE|CAPITALCOM|ICMARKETS):([A-Z0-9!._-]{2,20})\b/i
      );
      if (exSym) {
        result.symbol = cleanExchangeSymbol(exSym[1]);
        result.market = guessMarketTypeFromSymbol(result.symbol);
      }
    }

    // MT5 iPhone header pattern: "XAUUSD, sell 0.50" or "BTCUSDT buy 0.25"
    const mt5Header = text.match(
      /\b([A-Z]{3,12}[0-9!]*(?:\.[A-Z]+)?)[ \t]*[,:]?[ \t]+(buy|sell|long|short|alış|alis|satış|satis)[ \t]+([\d.,]+)/i
    );
    if (mt5Header) {
      if (!result.symbol) {
        result.symbol = cleanExchangeSymbol(mt5Header[1]);
        result.market = guessMarketTypeFromSymbol(result.symbol);
      }
      const dStr = mt5Header[2].toLowerCase();
      result.direction =
        dStr === 'buy' || dStr === 'long' || dStr.startsWith('al') ? 'long' : 'short';
      const q = parseTradingNumber(mt5Header[3]);
      if (q !== null && q > 0 && q < 1_000_000) result.quantity = q;
    }

    // Standalone known symbol fallback
    if (!result.symbol) {
      const knownSym = text.match(
        /\b(BTCUSDT|ETHUSDT|SOLUSDT|XRPUSDT|BNBUSDT|AVAXUSDT|XAUUSD|XAGUSD|USOIL|UKOIL|EURUSD|GBPUSD|USDJPY|USDCAD|AUDUSD|NZDUSD|USDCHF|EURGBP|GBPJPY|EURJPY|NAS100|US100|US500|SPX500|US30|NQ1!|MNQ1!|ES1!|MES1!|DXY|NVDA|AAPL|TSLA|MSFT|SPY|META|AMZN)\b/i
      );
      if (knownSym) {
        result.symbol = cleanExchangeSymbol(knownSym[1]);
        result.market = guessMarketTypeFromSymbol(result.symbol);
      }
    }

    // Direction fallback
    if (!result.direction) {
      if (/\b(long|buy|alış|alis|yükseliş|yukselis|bullish)\b/i.test(text)) {
        result.direction = 'long';
      } else if (/\b(short|sell|satış|satis|düşüş|dusus|bearish)\b/i.test(text)) {
        result.direction = 'short';
      }
    }

    // Timeframe fallback
    if (!result.timeframe) {
      const tfMatch = text.match(/\b(5m|15m|1h|4h|1d|1w|m5|m15|h1|h4|d1|w1)\b/i);
      if (tfMatch) result.timeframe = normalizeTimeframe(tfMatch[1]);
    }

    // MT5 iPhone entry -> exit arrow pattern: "3594.33 → 3582.10" or "3 594.33 -> 3 582.10"
    const arrowRegex = new RegExp(
      `(${numToken})[ \\t\\u00A0]*(?:→|->|=>|➜)[ \\t\\u00A0]*(${numToken})`
    );
    const arrowMatch = text.match(arrowRegex);
    if (arrowMatch) {
      const p1 = parseTradingNumber(arrowMatch[1]);
      const p2 = parseTradingNumber(arrowMatch[2]);
      if (p1 !== null && p1 > 0) result.entryPrice = p1;
      if (p2 !== null && p2 > 0) {
        result.exitPrice = p2;
        result.status = 'closed';
      }
    }

    // Labeled numeric fields (horizontal-only whitespace, never bleeds across lines or next numbers)
    const numCapture = `([+-]?\\$?[ \\t\\u00A0]*${numToken})`;

    const extractLabeled = (pattern: RegExp): number | null => {
      const m = text.match(pattern);
      return m ? parseTradingNumber(m[1]) : null;
    };

    if (result.entryPrice === undefined) {
      const entry = extractLabeled(
        new RegExp(
          `(?:entry[ \\t]*price|open[ \\t]*price|avg\\.?[ \\t]*fill[ \\t]*price|fill[ \\t]*price|giriş[ \\t]*fiyat[ıi]?|giris[ \\t]*fiyat[ıi]?|hedef[ \\t]*giriş|entry|giriş|giris|open)[ \\t]*[:=]?[ \\t]*${numCapture}`,
          'i'
        )
      );
      if (entry !== null && entry > 0) result.entryPrice = entry;
    }

    if (result.exitPrice === undefined) {
      const exit = extractLabeled(
        new RegExp(
          `(?:exit[ \\t]*price|close[ \\t]*price|çıkış[ \\t]*fiyat[ıi]?|cikis[ \\t]*fiyat[ıi]?|kapanış|kapanis|exit|çıkış|cikis|close)[ \\t]*[:=]?[ \\t]*${numCapture}`,
          'i'
        )
      );
      if (exit !== null && exit > 0) {
        result.exitPrice = exit;
        result.status = 'closed';
      }
    }

    const sl = extractLabeled(
      new RegExp(
        `(?:stop[ \\t]*loss|stop[ \\t]*level|stop[ \\t]*price|zarar[ \\t]*durdur|s[ \\t]*\\/[ \\t]*l|sl|stop)[ \\t]*[:=]?[ \\t]*${numCapture}`,
        'i'
      )
    );
    if (sl !== null && sl > 0) result.stopLoss = sl;

    const tp = extractLabeled(
      new RegExp(
        `(?:take[ \\t]*profit|profit[ \\t]*level|target[ \\t]*price|kâr[ \\t]*al|kar[ \\t]*al|t[ \\t]*\\/[ \\t]*p|tp|target|hedef)[ \\t]*[:=]?[ \\t]*${numCapture}`,
        'i'
      )
    );
    if (tp !== null && tp > 0) result.takeProfit = tp;

    if (result.quantity === undefined) {
      const qty = extractLabeled(
        new RegExp(
          `(?:quantity|volume|contracts|hacim|miktar|adet|size|qty|lot)[ \\t]*[:=]?[ \\t]*${numCapture}`,
          'i'
        )
      );
      if (qty !== null && qty > 0) result.quantity = qty;
    }

    const comm = extractLabeled(
      new RegExp(`(?:commission|komisyon|fee|ücret|ucret)[ \\t]*[:=]?[ \\t]*${numCapture}`, 'i')
    );
    if (comm !== null) result.commission = Math.abs(comm);

    const pnl = extractLabeled(
      new RegExp(
        `(?:net[ \\t]*p&?l|profit|realized|net[ \\t]*kâr|net[ \\t]*kar|kâr|kar|pnl)[ \\t]*[:=]?[ \\t]*${numCapture}`,
        'i'
      )
    );
    if (pnl !== null) result.netPnl = pnl;

    // Extract timestamps (up to 2 dates: entryDate, exitDate)
    const dateMatches = text.match(
      /\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}(?:[T \t]+\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}[./]\d{1,2}[./]\d{4}(?:[ \t]+\d{1,2}:\d{2}(?::\d{2})?)?/g
    );
    if (dateMatches && dateMatches.length >= 1) {
      const d1 = parseTradingDate(dateMatches[0]);
      if (d1) result.entryDate = d1;
      if (dateMatches.length >= 2) {
        const d2 = parseTradingDate(dateMatches[1]);
        if (d2) result.exitDate = d2;
      }
    }
  }

  // Build human-readable Turkish matched fields summary
  if (result.symbol) result.matchedFields.push(`Sembol: ${result.symbol}`);
  if (result.direction) result.matchedFields.push(`Yön: ${result.direction.toUpperCase()}`);
  if (result.entryPrice !== undefined) result.matchedFields.push(`Giriş: ${result.entryPrice}`);
  if (result.exitPrice !== undefined) result.matchedFields.push(`Çıkış: ${result.exitPrice}`);
  if (result.stopLoss !== undefined) result.matchedFields.push(`SL: ${result.stopLoss}`);
  if (result.takeProfit !== undefined) result.matchedFields.push(`TP: ${result.takeProfit}`);
  if (result.quantity !== undefined) result.matchedFields.push(`Miktar: ${result.quantity}`);
  if (result.commission !== undefined) result.matchedFields.push(`Komisyon: $${result.commission}`);
  if (result.netPnl !== undefined) result.matchedFields.push(`K/Z: $${result.netPnl}`);
  if (result.timeframe) result.matchedFields.push(`TF: ${result.timeframe}`);

  return result;
}

export interface NormalizedImportDataset {
  detectedFormat: 'metatrader5' | 'tradingview_strategy' | 'tradingview_orders' | 'generic';
  formatLabel: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

/**
 * Extracts clean tabular rows from:
 * - MetaTrader 5 Excel (.xlsx) or HTML (.html/.htm) Trade History Reports (auto-locates Positions section & disambiguates duplicate Time/Price columns!)
 * - TradingView Strategy Tester "List of Trades" CSV (auto-pairs Entry + Exit rows by Trade #!)
 * - TradingView Paper Trading / Order History CSV
 * - Any standard CSV/Excel trade journal file
 */
export function extractImportDataset(workbook: XLSX.WorkBook): NormalizedImportDataset {
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (matrix.length === 0) {
    return { detectedFormat: 'generic', formatLabel: 'CSV / Excel', headers: [], rows: [] };
  }

  // 1) Detect MetaTrader 5 Trade History Report ("Positions" table with Time, Position, Symbol, Type, Volume, Price, S/L, T/P, Time, Price, Commission, Swap, Profit)
  for (let r = 0; r < Math.min(matrix.length, 40); r++) {
    const rowLower = (matrix[r] || []).map((c) => String(c || '').trim().toLowerCase());
    const hasSymbol = rowLower.includes('symbol') || rowLower.includes('sembol');
    const hasType = rowLower.includes('type') || rowLower.includes('tip') || rowLower.includes('tür');
    const hasVolume = rowLower.includes('volume') || rowLower.includes('hacim');
    const priceIndices = rowLower
      .map((c, idx) => (c === 'price' || c === 'fiyat' ? idx : -1))
      .filter((idx) => idx >= 0);

    if (hasSymbol && hasType && hasVolume && priceIndices.length >= 2) {
      const timeIndices = rowLower
        .map((c, idx) => (c === 'time' || c === 'zaman' ? idx : -1))
        .filter((idx) => idx >= 0);
      const symIdx = rowLower.findIndex((c) => c === 'symbol' || c === 'sembol');
      const typeIdx = rowLower.findIndex((c) => c === 'type' || c === 'tip' || c === 'tür');
      const volIdx = rowLower.findIndex((c) => c === 'volume' || c === 'hacim');
      const slIdx = rowLower.findIndex((c) => c.replace(/\s/g, '') === 's/l' || c === 'sl');
      const tpIdx = rowLower.findIndex((c) => c.replace(/\s/g, '') === 't/p' || c === 'tp');
      const commIdx = rowLower.findIndex((c) => c === 'commission' || c === 'komisyon');
      const swapIdx = rowLower.findIndex((c) => c === 'swap');
      const profIdx = rowLower.findIndex((c) => c === 'profit' || c === 'kâr' || c === 'kar');

      const mt5Headers = [
        'Entry Time',
        'Exit Time',
        'Symbol',
        'Direction',
        'Volume',
        'Entry Price',
        'Exit Price',
        'Stop Loss',
        'Take Profit',
        'Commission',
        'Profit',
      ];
      const mt5Rows: Record<string, unknown>[] = [];

      for (let i = r + 1; i < matrix.length; i++) {
        const line = matrix[i] || [];
        const firstCell = String(line[0] || '').trim().toLowerCase();
        // Stop at the next MT5 report section (Orders / Deals / Results)
        if (
          firstCell === 'orders' ||
          firstCell === 'deals' ||
          firstCell === 'emirler' ||
          firstCell === 'işlemler' ||
          firstCell === 'results' ||
          firstCell.startsWith('total')
        ) {
          break;
        }
        const symVal = String(line[symIdx] || '').trim();
        const typeVal = String(line[typeIdx] || '').trim().toLowerCase();
        if (!symVal || !['buy', 'sell', 'alış', 'alis', 'satış', 'satis'].includes(typeVal)) {
          continue;
        }

        const commVal = commIdx >= 0 ? parseTradingNumber(line[commIdx]) || 0 : 0;
        const swapVal = swapIdx >= 0 ? parseTradingNumber(line[swapIdx]) || 0 : 0;
        const totalComm = Math.abs(commVal) + (swapVal < 0 ? Math.abs(swapVal) : 0);

        mt5Rows.push({
          'Entry Time': timeIndices[0] !== undefined ? line[timeIndices[0]] : '',
          'Exit Time': timeIndices[1] !== undefined ? line[timeIndices[1]] : '',
          Symbol: cleanExchangeSymbol(symVal),
          Direction: typeVal === 'buy' || typeVal.startsWith('al') ? 'Long' : 'Short',
          Volume: line[volIdx],
          'Entry Price': line[priceIndices[0]],
          'Exit Price': line[priceIndices[1]],
          'Stop Loss': slIdx >= 0 ? line[slIdx] : '',
          'Take Profit': tpIdx >= 0 ? line[tpIdx] : '',
          Commission: totalComm,
          Profit: profIdx >= 0 ? line[profIdx] : '',
        });
      }

      if (mt5Rows.length > 0) {
        return {
          detectedFormat: 'metatrader5',
          formatLabel: 'MetaTrader 5 Raporu (Otomatik Tanındı)',
          headers: mt5Headers,
          rows: mt5Rows,
        };
      }
    }
  }

  // 2) Standard object rows for TradingView & Generic CSV/Excel
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
    defval: '',
    raw: true,
  });
  if (rawObjects.length === 0) {
    return { detectedFormat: 'generic', formatLabel: 'CSV / Excel', headers: [], rows: [] };
  }

  const cols = Object.keys(rawObjects[0]);
  const colsLower = cols.map((c) => c.trim().toLowerCase());

  // 2a) TradingView Strategy Tester "List of Trades" CSV (Trade #, Type [Entry/Exit Long/Short], Date/Time, Price, Contracts, Profit)
  const tradeNumCol = cols.find((c) => /^trade\s*#$/i.test(c.trim()));
  const tvTypeCol = cols.find((c) => /^type$/i.test(c.trim()));
  if (tradeNumCol && tvTypeCol) {
    const sampleType = String(rawObjects[0][tvTypeCol] || '').toLowerCase();
    if (sampleType.includes('entry') || sampleType.includes('exit')) {
      const dateCol = cols.find((c) => /date/i.test(c)) || '';
      const priceCol = cols.find((c) => /price/i.test(c)) || '';
      const qtyCol = cols.find((c) => /contracts|qty|size/i.test(c)) || '';
      const profitCol = cols.find((c) => /^profit/i.test(c.trim())) || '';
      const signalCol = cols.find((c) => /signal/i.test(c)) || '';
      const symCol = cols.find((c) => /symbol|ticker/i.test(c)) || '';

      const grouped = new Map<
        string,
        { entry?: Record<string, unknown>; exit?: Record<string, unknown> }
      >();
      for (const row of rawObjects) {
        const id = String(row[tradeNumCol] || '').trim();
        if (!id) continue;
        const tVal = String(row[tvTypeCol] || '').toLowerCase();
        const pair = grouped.get(id) || {};
        if (tVal.includes('entry')) pair.entry = row;
        else if (tVal.includes('exit')) pair.exit = row;
        grouped.set(id, pair);
      }

      const tvHeaders = [
        'Entry Date',
        'Exit Date',
        'Symbol',
        'Direction',
        'Entry Price',
        'Exit Price',
        'Quantity',
        'Net PnL',
        'Strategy',
      ];
      const tvRows: Record<string, unknown>[] = [];
      for (const [, pair] of grouped.entries()) {
        const ref = pair.entry || pair.exit;
        if (!ref) continue;
        const typeStr = String(ref[tvTypeCol] || '').toLowerCase();
        const dir = typeStr.includes('short') ? 'Short' : 'Long';
        tvRows.push({
          'Entry Date': pair.entry && dateCol ? pair.entry[dateCol] : '',
          'Exit Date': pair.exit && dateCol ? pair.exit[dateCol] : '',
          Symbol: symCol && ref[symCol] ? cleanExchangeSymbol(String(ref[symCol])) : 'TV_TRADE',
          Direction: dir,
          'Entry Price': pair.entry && priceCol ? pair.entry[priceCol] : '',
          'Exit Price': pair.exit && priceCol ? pair.exit[priceCol] : '',
          Quantity: qtyCol ? ref[qtyCol] : 1,
          'Net PnL': pair.exit && profitCol ? pair.exit[profitCol] : '',
          Strategy: pair.entry && signalCol ? pair.entry[signalCol] : 'TradingView',
        });
      }

      if (tvRows.length > 0) {
        return {
          detectedFormat: 'tradingview_strategy',
          formatLabel: 'TradingView İşlem Listesi (Otomatik Eşleştirildi)',
          headers: tvHeaders,
          rows: tvRows,
        };
      }
    }
  }

  // 2b) TradingView Order History CSV (Symbol, Side, Fill Price, Qty, Placing Time, Closing Time)
  const isTvOrders =
    colsLower.includes('symbol') &&
    colsLower.includes('side') &&
    (colsLower.includes('fill price') || colsLower.includes('placing time'));

  return {
    detectedFormat: isTvOrders ? 'tradingview_orders' : 'generic',
    formatLabel: isTvOrders ? 'TradingView Emir Geçmişi (Otomatik Tanındı)' : 'CSV / Excel Dosyası',
    headers: cols,
    rows: rawObjects,
  };
}
