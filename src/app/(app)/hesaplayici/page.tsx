'use client';

import React, { useMemo, useState } from 'react';
import { Calculator, ShieldAlert, Target, TrendingUp, AlertCircle } from 'lucide-react';
import { useData } from '@/context/DataContext';
import { cn, formatNumber, formatPercent, formatPrice, formatRR, formatUSD } from '@/lib/format';
import { Badge, Card, FieldLabel } from '@/components/ui/Primitives';
import type { TradeDirection } from '@/types';

const RISK_PRESETS = [0.25, 0.5, 1, 1.5, 2, 3];

export default function RiskCalculatorPage() {
  const { accounts, trades } = useData();

  const [balance, setBalance] = useState<string>('25000');
  const [riskPercent, setRiskPercent] = useState<string>('1');
  const [direction, setDirection] = useState<TradeDirection>('long');
  const [entryPrice, setEntryPrice] = useState<string>('92500');
  const [stopLoss, setStopLoss] = useState<string>('91400');
  const [takeProfit, setTakeProfit] = useState<string>('95250');
  const [contractSize, setContractSize] = useState<string>('1'); // 1 for Crypto/Stocks, 100000 for FX lot, 100 for Gold

  const applyAccountBalance = (accId: string) => {
    const acc = accounts.find((a) => a.id === accId);
    if (!acc) return;
    const pnl = trades
      .filter((t) => t.accountId === acc.id && t.status === 'closed')
      .reduce((s, t) => s + t.netPnl, 0);
    setBalance(String(Number((acc.initialBalance + pnl).toFixed(2))));
  };

  const result = useMemo(() => {
    const bal = parseFloat(balance);
    const riskPct = parseFloat(riskPercent);
    const entry = parseFloat(entryPrice);
    const sl = parseFloat(stopLoss);
    const tp = parseFloat(takeProfit);
    const multiplier = parseFloat(contractSize) || 1;

    if (!Number.isFinite(bal) || bal <= 0 || !Number.isFinite(riskPct) || riskPct <= 0) {
      return { error: 'Geçerli bir USD hesap bakiyesi ve risk yüzdesi girin.' };
    }
    if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(sl) || sl <= 0) {
      return { error: 'Geçerli bir giriş fiyatı ve Stop Loss seviyesi girin.' };
    }
    if (entry === sl) {
      return { error: 'Giriş fiyatı ve Stop Loss aynı olamaz.' };
    }
    if (direction === 'long' && sl > entry) {
      return { error: 'Long işlemde Stop Loss, giriş fiyatının altında olmalıdır.' };
    }
    if (direction === 'short' && sl < entry) {
      return { error: 'Short işlemde Stop Loss, giriş fiyatının üzerinde olmalıdır.' };
    }

    const riskAmountUsd = (bal * riskPct) / 100;
    const stopDistance = Math.abs(entry - sl);
    const stopDistancePct = (stopDistance / entry) * 100;

    // Position size in units/lots
    const maxUnits = riskAmountUsd / stopDistance;
    const maxLots = maxUnits / multiplier;
    const positionNotional = maxUnits * entry;
    const effectiveLeverage = positionNotional / bal;

    // Target TP metrics
    let rr: number | null = null;
    let potentialProfitUsd: number | null = null;
    let potentialReturnPct: number | null = null;
    let tpWarning: string | null = null;

    if (Number.isFinite(tp) && tp > 0) {
      const dirSign = direction === 'long' ? 1 : -1;
      const rewardDistance = (tp - entry) * dirSign;
      if (rewardDistance <= 0) {
        tpWarning =
          direction === 'long'
            ? 'Long işlemde Take Profit giriş fiyatının üzerinde olmalıdır.'
            : 'Short işlemde Take Profit giriş fiyatının altında olmalıdır.';
      } else {
        rr = rewardDistance / stopDistance;
        potentialProfitUsd = riskAmountUsd * rr;
        potentialReturnPct = (potentialProfitUsd / bal) * 100;
      }
    }

    const rLevels = [1, 1.5, 2, 2.5, 3, 4, 5].map((r) => {
      const dirSign = direction === 'long' ? 1 : -1;
      const targetPrice = entry + dirSign * stopDistance * r;
      const profitUsd = riskAmountUsd * r;
      const accountGrowthPct = (profitUsd / bal) * 100;
      return { r, targetPrice, profitUsd, accountGrowthPct };
    });

    return {
      error: null,
      riskAmountUsd,
      stopDistance,
      stopDistancePct,
      maxUnits,
      maxLots,
      positionNotional,
      effectiveLeverage,
      rr,
      potentialProfitUsd,
      potentialReturnPct,
      tpWarning,
      rLevels,
    };
  }, [balance, riskPercent, direction, entryPrice, stopLoss, takeProfit, contractSize]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Calculator className="h-5 w-5 text-emerald-500" />
          Risk ve Pozisyon Büyüklüğü Hesaplayıcı
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          USD hesap bakiyeniz, risk yüzdeniz ve stop mesafenize göre maksimum pozisyon büyüklüğünü ve
          hedef R:R oranlarını anlık hesaplayın.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Input Form */}
        <Card className="lg:col-span-5 space-y-4">
          {accounts.length > 0 && (
            <div>
              <FieldLabel hint="Güncel bakiyeyi tek tıkla doldur">Portföyden Bakiye Çek</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => applyAccountBalance(acc.id)}
                    className="text-[11px] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    {acc.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel required hint="USD ($)">
                Hesap Bakiyesi
              </FieldLabel>
              <input
                type="number"
                step="any"
                min="0"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="input-base font-num"
              />
            </div>

            <div>
              <FieldLabel required hint="İşlem başı">
                Risk Yüzdesi (%)
              </FieldLabel>
              <input
                type="number"
                step="0.1"
                min="0.05"
                max="100"
                value={riskPercent}
                onChange={(e) => setRiskPercent(e.target.value)}
                className="input-base font-num"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {RISK_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setRiskPercent(String(p))}
                className={cn(
                  'font-num text-xs px-2.5 py-1 rounded-md border transition-colors cursor-pointer',
                  Number(riskPercent) === p
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-semibold'
                    : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                %{p}
              </button>
            ))}
          </div>

          <div>
            <FieldLabel required>İşlem Yönü</FieldLabel>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection('long')}
                className={cn(
                  'h-10 rounded-lg text-xs font-bold border transition-colors cursor-pointer',
                  direction === 'long'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                )}
              >
                LONG (Alış)
              </button>
              <button
                type="button"
                onClick={() => setDirection('short')}
                className={cn(
                  'h-10 rounded-lg text-xs font-bold border transition-colors cursor-pointer',
                  direction === 'short'
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                    : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                )}
              >
                SHORT (Satış)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel required>Giriş Fiyatı</FieldLabel>
              <input
                type="number"
                step="any"
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                className="input-base font-num"
              />
            </div>
            <div>
              <FieldLabel required>Stop Loss</FieldLabel>
              <input
                type="number"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className="input-base font-num"
              />
            </div>
            <div>
              <FieldLabel>Take Profit</FieldLabel>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                className="input-base font-num"
              />
            </div>
          </div>

          <div>
            <FieldLabel hint="Lot/Kontrat dönüşümü için">Enstrüman / Kontrat Çarpanı</FieldLabel>
            <select
              value={contractSize}
              onChange={(e) => setContractSize(e.target.value)}
              className="input-base text-xs"
            >
              <option value="1">1 — Kripto Coin / ABD Hisse Senedi (Doğrudan Adet)</option>
              <option value="100000">100.000 — Forex Standart Lot (EURUSD, GBPUSD)</option>
              <option value="100">100 — Altın (XAUUSD Standart Lot = 100 Ons)</option>
              <option value="20">20 — Nasdaq E-mini (NQ1! — $20 / puan)</option>
              <option value="50">50 — S&amp;P 500 E-mini (ES1! — $50 / puan)</option>
            </select>
          </div>
        </Card>

        {/* Right: Live Results & R-Multiple Table */}
        <div className="lg:col-span-7 space-y-4">
          {result.error ? (
            <Card className="border-amber-500/30 bg-amber-500/5">
              <div className="flex items-center gap-2.5 text-amber-400 text-sm font-medium">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <span>{result.error}</span>
              </div>
            </Card>
          ) : (
            <>
              {/* Hero Result Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Card padding="sm" className="border-emerald-500/25">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Önerilen Pozisyon Büyüklüğü
                    </span>
                    <TrendingUp className="h-4 w-4 text-emerald-500" />
                  </div>
                  <p className="font-num text-2xl font-bold text-emerald-500 mt-1.5">
                    {formatNumber(result.maxLots!, result.maxLots! < 10 ? 4 : 2)}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                    {Number(contractSize) === 1
                      ? 'Adet / Coin / Hisse'
                      : `${formatNumber(result.maxLots!, 3)} Lot / Kontrat`}
                  </p>
                </Card>

                <Card padding="sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Riske Edilen Tutar
                    </span>
                    <ShieldAlert className="h-4 w-4 text-rose-400" />
                  </div>
                  <p className="font-num text-2xl font-bold text-rose-400 mt-1.5">
                    -{formatUSD(result.riskAmountUsd!)}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                    Stop Mesafesi: {formatPercent(result.stopDistancePct!)} ({formatPrice(result.stopDistance!)})
                  </p>
                </Card>

                <Card padding="sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Hedef Kâr &amp; R:R
                    </span>
                    <Target className="h-4 w-4 text-sky-400" />
                  </div>
                  {result.rr != null && result.potentialProfitUsd != null ? (
                    <>
                      <p className="font-num text-2xl font-bold text-emerald-500 mt-1.5">
                        +{formatUSD(result.potentialProfitUsd)}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 font-num">
                        R:R {formatRR(result.rr)} · Hesap +{formatPercent(result.potentialReturnPct ?? 0)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-num text-xl font-bold text-[var(--text-muted)] mt-1.5">—</p>
                      <p className="text-[11px] text-amber-400 mt-1">
                        {result.tpWarning || 'Take Profit girerek hedefi görün'}
                      </p>
                    </>
                  )}
                </Card>
              </div>

              {/* Position Exposure Details */}
              <Card padding="sm">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-[var(--text-muted)] block text-[11px]">Toplam Pozisyon Değeri</span>
                    <span className="font-num text-base font-bold mt-0.5 block">
                      {formatUSD(result.positionNotional!)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block text-[11px]">Etkin Kaldıraç</span>
                    <span
                      className={cn(
                        'font-num text-base font-bold mt-0.5 block',
                        result.effectiveLeverage! > 10 ? 'text-amber-400' : 'text-[var(--text-primary)]'
                      )}
                    >
                      {result.effectiveLeverage!.toFixed(2)}x
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block text-[11px]">Başabaş Win Rate</span>
                    <span className="font-num text-base font-bold mt-0.5 block text-sky-400">
                      {result.rr ? `%${((1 / (1 + result.rr)) * 100).toFixed(1)}` : '—'}
                    </span>
                  </div>
                </div>
              </Card>

              {/* R-Multiple Target Matrix */}
              <Card>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-sm font-semibold">Hedef R:R Seviye Tablosu</h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Farklı R katlarında hedef fiyat ve USD kâr projeksiyonu
                    </p>
                  </div>
                  <Badge variant={direction === 'long' ? 'profit' : 'loss'}>
                    {direction === 'long' ? 'LONG' : 'SHORT'}
                  </Badge>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] uppercase">
                        <th className="py-2 pr-3 font-medium">R Katı</th>
                        <th className="py-2 px-3 font-medium">Hedef Fiyat</th>
                        <th className="py-2 px-3 font-medium text-right">Tahmini Kâr (USD)</th>
                        <th className="py-2 pl-3 font-medium text-right">Hesap Getirisi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-num">
                      {result.rLevels!.map((lvl) => (
                        <tr key={lvl.r} className="hover:bg-[var(--bg-hover)]/40">
                          <td className="py-2.5 pr-3 font-bold text-sky-400">1:{lvl.r}</td>
                          <td className="py-2.5 px-3 text-[var(--text-primary)]">
                            {formatPrice(lvl.targetPrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-emerald-500">
                            +{formatUSD(lvl.profitUsd)}
                          </td>
                          <td className="py-2.5 pl-3 text-right text-[var(--text-secondary)]">
                            +{formatPercent(lvl.accountGrowthPct)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
