import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a USD amount using Turkish locale conventions while strictly preserving USD ($).
 */
export function formatUSD(
  amount: number,
  options?: { showSign?: boolean; compact?: boolean; decimals?: number }
): string {
  const { showSign = false, compact = false, decimals = 2 } = options || {};
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : showSign && amount > 0 ? '+' : '';

  if (compact && abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}M`;
  }
  if (compact && abs >= 10_000) {
    return `${sign}$${(abs / 1_000).toLocaleString('tr-TR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}B`;
  }

  return `${sign}$${abs.toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * Compact USD format tailored for tight mobile calendar tiles (e.g. +$1.2K, -$425, +$2K)
 * so digits never clip into "+$1..." on 360px-430px phone screens.
 */
export function formatCompactCalendarUSD(amount: number, showSign = true): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : showSign && amount > 0 ? '+' : '';

  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${sign}$${val}M`;
  }
  if (abs >= 10_000) {
    return `${sign}$${Math.round(abs / 1_000)}K`;
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${sign}$${val}K`;
  }
  return `${sign}$${Math.round(abs)}`;
}

export function formatPercent(
  value: number,
  options?: { showSign?: boolean; decimals?: number }
): string {
  const { showSign = false, decimals = 2 } = options || {};
  const sign = value < 0 ? '-' : showSign && value > 0 ? '+' : '';
  return `${sign}%${Math.abs(value).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || Number.isNaN(price)) return '—';
  const abs = Math.abs(price);
  let maxDecimals = 2;
  if (abs > 0 && abs < 0.01) maxDecimals = 6;
  else if (abs < 1) maxDecimals = 5;
  else if (abs < 20) maxDecimals = 4;
  else if (abs < 1000) maxDecimals = 2;
  else maxDecimals = 2;

  return price.toLocaleString('tr-TR', {
    minimumFractionDigits: abs < 20 && abs > 0 ? Math.min(4, maxDecimals) : 2,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function formatRR(rr: number | null | undefined): string {
  if (rr === null || rr === undefined || !Number.isFinite(rr)) return '—';
  const sign = rr > 0 ? '+' : '';
  return `${sign}${rr.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}R`;
}

export function formatDateTR(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';

  if (withTime) {
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return d.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
