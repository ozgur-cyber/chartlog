'use client';

import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  AlertTriangle,
  CheckCircle2,
  Download,
  ArrowRight,
} from 'lucide-react';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { calculateTradeMetrics } from '@/lib/calculations';
import { formatUSD } from '@/lib/format';
import { Badge, Button, FieldLabel, Modal } from '@/components/ui/Primitives';
import { MARKET_LABELS, type MarketType, type TradeDirection, type TradeInput } from '@/types';

type MappingField =
  | 'entryDate'
  | 'exitDate'
  | 'symbol'
  | 'direction'
  | 'entryPrice'
  | 'exitPrice'
  | 'quantity'
  | 'commission'
  | 'stopLoss'
  | 'takeProfit'
  | 'netPnl'
  | 'strategy'
  | 'market'
  | 'notes';

const FIELD_DEFINITIONS: Array<{ key: MappingField; label: string; required?: boolean }> = [
  { key: 'entryDate', label: 'Giriş Tarihi', required: true },
  { key: 'symbol', label: 'Sembol / Parite', required: true },
  { key: 'direction', label: 'Yön (Long / Short)', required: true },
  { key: 'entryPrice', label: 'Giriş Fiyatı', required: true },
  { key: 'exitPrice', label: 'Çıkış Fiyatı' },
  { key: 'quantity', label: 'Miktar / Lot', required: true },
  { key: 'commission', label: 'Komisyon (USD)' },
  { key: 'exitDate', label: 'Çıkış Tarihi' },
  { key: 'stopLoss', label: 'Stop Loss' },
  { key: 'takeProfit', label: 'Take Profit' },
  { key: 'netPnl', label: 'Net P&L (USD - Opsiyonel)' },
  { key: 'market', label: 'Piyasa Türü' },
  { key: 'strategy', label: 'Strateji' },
  { key: 'notes', label: 'Notlar' },
];

const AUTO_MATCH_HINTS: Record<MappingField, string[]> = {
  entryDate: ['tarih', 'giriş tarih', 'giris tarih', 'entry date', 'date', 'open time', 'time'],
  exitDate: ['çıkış tarih', 'cikis tarih', 'exit date', 'close time'],
  symbol: ['sembol', 'parite', 'symbol', 'pair', 'ticker', 'instrument', 'asset'],
  direction: ['yön', 'yon', 'side', 'direction', 'type', 'position'],
  entryPrice: ['giriş', 'giris', 'entry', 'entry price', 'open price', 'buy price'],
  exitPrice: ['çıkış', 'cikis', 'exit', 'exit price', 'close price', 'sell price'],
  quantity: ['miktar', 'lot', 'adet', 'qty', 'quantity', 'size', 'volume', 'contracts'],
  commission: ['komisyon', 'fee', 'commission', 'fees', 'ücret'],
  stopLoss: ['stop', 'sl', 'stop loss'],
  takeProfit: ['take profit', 'tp', 'hedef'],
  netPnl: ['net pnl', 'pnl', 'profit', 'kâr', 'kar', 'net kâr', 'realized'],
  market: ['piyasa', 'market', 'category'],
  strategy: ['strateji', 'strategy', 'setup'],
  notes: ['not', 'notes', 'comment', 'açıklama'],
};

function parseFlexibleNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw)
    .replace(/\$/g, '')
    .replace(/\s/g, '')
    .replace(/,/g, '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed) {
      const d = new Date(parsed.y, parsed.m - 1, parsed.d, parsed.H, parsed.M, parsed.S);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  const d = new Date(String(raw));
  if (!Number.isNaN(d.getTime())) return d.toISOString();
  return null;
}

function parseDirection(raw: unknown): TradeDirection | null {
  const s = String(raw || '').trim().toLowerCase();
  if (['long', 'buy', 'alış', 'alis', 'b', 'l'].includes(s)) return 'long';
  if (['short', 'sell', 'satış', 'satis', 's'].includes(s)) return 'short';
  return null;
}

function parseMarket(raw: unknown, fallback: MarketType): MarketType {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('kripto') || s.includes('crypto')) return 'crypto';
  if (s.includes('forex') || s.includes('fx')) return 'forex';
  if (s.includes('hisse') || s.includes('stock') || s.includes('abd')) return 'us_stocks';
  if (s.includes('emtia') || s.includes('commod')) return 'commodities';
  if (s.includes('endeks') || s.includes('vadeli') || s.includes('indic') || s.includes('future')) return 'indices';
  return fallback;
}

interface ParsedRowResult {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  trade: TradeInput | null;
}

export function CsvImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { accounts, selectedAccountId, importTradesBatch } = useData();
  const toast = useToast();

  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Partial<Record<MappingField, string>>>({});
  const [targetAccountId, setTargetAccountId] = useState<string>(
    selectedAccountId !== 'all' ? selectedAccountId : accounts[0]?.id || ''
  );
  const [defaultMarket, setDefaultMarket] = useState<MarketType>('crypto');
  const [importing, setImporting] = useState(false);

  const resetState = () => {
    setFileName('');
    setHeaders([]);
    setRawRows([]);
    setMapping({});
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      if (rows.length === 0) {
        toast.warning('Boş dosya', 'Seçtiğiniz dosyada içe aktarılacak satır bulunamadı.');
        return;
      }

      const detectedHeaders = Object.keys(rows[0]);
      setFileName(file.name);
      setHeaders(detectedHeaders);
      setRawRows(rows);

      // Auto-map matching columns
      const autoMap: Partial<Record<MappingField, string>> = {};
      for (const field of Object.keys(AUTO_MATCH_HINTS) as MappingField[]) {
        const hints = AUTO_MATCH_HINTS[field];
        const match = detectedHeaders.find((h) => {
          const low = h.trim().toLowerCase();
          return hints.some((hint) => low === hint || low.includes(hint));
        });
        if (match) autoMap[field] = match;
      }
      setMapping(autoMap);
      if (!targetAccountId && accounts[0]) setTargetAccountId(accounts[0].id);
    } catch {
      toast.error('Dosya okunamadı', 'Lütfen geçerli bir .csv veya .xlsx dosyası yükleyin.');
    } finally {
      e.target.value = '';
    }
  };

  const downloadTemplate = () => {
    const sample = [
      'Tarih,CikisTarihi,Sembol,Piyasa,Yon,Giris,Cikis,Miktar,Komisyon,StopLoss,TakeProfit,Strateji,Notlar',
      '2026-12-10 10:30,2026-12-10 15:00,BTCUSDT,Kripto,Long,92000,93800,0.4,12,91200,94000,Breakout,4S direnc kirilimi',
      '2026-12-12 11:00,2026-12-12 14:20,EURUSD,Forex,Short,1.0860,1.0815,1.5,10,1.0885,1.0810,Likidite Süpürme,Londra seansi',
      '2026-12-14 16:45,2026-12-14 20:10,AAPL,ABD Borsası,Long,230.5,234.2,100,3.5,228.5,235.0,Trend Takibi,VWAP uzeri',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chartlog-ornek-sablon.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const validatedRows: ParsedRowResult[] = useMemo(() => {
    if (rawRows.length === 0) return [];
    const accId = targetAccountId || accounts[0]?.id || '';

    return rawRows.map((row, idx) => {
      const errors: string[] = [];
      const getVal = (field: MappingField) => (mapping[field] ? row[mapping[field]!] : '');

      const entryDateIso = parseFlexibleDate(getVal('entryDate'));
      if (!entryDateIso) errors.push('Geçersiz giriş tarihi');

      const symbol = String(getVal('symbol') || '').trim().toUpperCase();
      if (!symbol) errors.push('Sembol eksik');

      const direction = parseDirection(getVal('direction'));
      if (!direction) errors.push('Yön Long/Short olmalı');

      const entryPrice = parseFlexibleNumber(getVal('entryPrice'));
      if (entryPrice === null || entryPrice <= 0) errors.push('Geçersiz giriş fiyatı');

      const quantity = parseFlexibleNumber(getVal('quantity'));
      if (quantity === null || quantity <= 0) errors.push('Geçersiz miktar');

      const exitPrice = parseFlexibleNumber(getVal('exitPrice'));
      const exitDateIso = parseFlexibleDate(getVal('exitDate'));
      const commission = Math.max(0, parseFlexibleNumber(getVal('commission')) ?? 0);
      const stopLoss = parseFlexibleNumber(getVal('stopLoss'));
      const takeProfit = parseFlexibleNumber(getVal('takeProfit'));
      const explicitNetPnl = parseFlexibleNumber(getVal('netPnl'));
      const market = parseMarket(getVal('market'), defaultMarket);
      const strategy = String(getVal('strategy') || '').trim();
      const notes = String(getVal('notes') || '').trim();

      if (!accId) errors.push('Hedef portföy seçilmedi');

      if (errors.length > 0 || !entryDateIso || !direction || !entryPrice || !quantity) {
        return { rowNumber: idx + 2, valid: false, errors, trade: null };
      }

      const isClosed = exitPrice !== null && exitPrice > 0;
      const calc = calculateTradeMetrics({
        market,
        symbol,
        direction,
        entryPrice,
        exitPrice: isClosed ? exitPrice : null,
        quantity,
        commission,
        stopLoss: stopLoss && stopLoss > 0 ? stopLoss : null,
        takeProfit: takeProfit && takeProfit > 0 ? takeProfit : null,
      });

      const netPnl = explicitNetPnl !== null ? Number(explicitNetPnl.toFixed(2)) : calc.netPnl;

      const trade: TradeInput = {
        accountId: accId,
        market,
        symbol,
        direction,
        status: isClosed ? 'closed' : 'open',
        entryDate: entryDateIso,
        exitDate: isClosed ? exitDateIso || entryDateIso : null,
        entryPrice,
        exitPrice: isClosed ? exitPrice : null,
        quantity,
        commission,
        stopLoss: stopLoss && stopLoss > 0 ? stopLoss : null,
        takeProfit: takeProfit && takeProfit > 0 ? takeProfit : null,
        netPnl: isClosed ? netPnl : 0,
        pnlPercent: isClosed ? calc.pnlPercent : 0,
        riskReward: calc.riskReward,
        plannedRR: calc.plannedRR,
        strategy,
        emotions: [],
        mistakes: [],
        preTradeNotes: notes,
        postTradeNotes: '',
        screenshotUrl: null,
        screenshotPath: null,
        playbookId: null,
        checkedRuleIds: [],
        ruleComplianceScore: null,
      };

      return { rowNumber: idx + 2, valid: true, errors: [], trade };
    });
  }, [rawRows, mapping, targetAccountId, accounts, defaultMarket]);

  const validTrades = useMemo(
    () => validatedRows.filter((r) => r.valid && r.trade).map((r) => r.trade!),
    [validatedRows]
  );
  const invalidCount = validatedRows.length - validTrades.length;

  const handleImport = async () => {
    if (validTrades.length === 0) {
      toast.error('İçe aktarılacak geçerli satır yok', 'Lütfen sütun eşleştirmelerini kontrol edin.');
      return;
    }
    setImporting(true);
    try {
      await importTradesBatch(validTrades);
      toast.success(
        `${validTrades.length} işlem başarıyla aktarıldı`,
        invalidCount > 0 ? `${invalidCount} geçersiz satır atlandı.` : 'Tüm satırlar günlüğe eklendi.'
      );
      handleClose();
    } catch (err) {
      toast.error('Toplu aktarım hatası', err instanceof Error ? err.message : 'İşlemler kaydedilemedi.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="CSV / Excel Toplu İşlem İçe Aktarma"
      subtitle=".csv veya .xlsx dosyası yükleyin, sütunları eşleştirin ve geçerli işlemleri toplu olarak kaydedin"
      size="2xl"
    >
      <div className="space-y-5">
        {rawRows.length === 0 ? (
          <>
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-alt)]/60 hover:bg-[var(--bg-hover)]/60 py-12 px-6 cursor-pointer transition-colors">
              <div className="h-12 w-12 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 mb-3">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                CSV veya Excel (.xlsx) dosyanızı seçin
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1 text-center max-w-md">
                Binance, Interactive Brokers, MetaTrader, TradingView veya kendi Excel tablonuzdan
                dışa aktardığınız işlem listelerini kolayca eşleştirip aktarabilirsiniz.
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950">
                <Upload className="h-3.5 w-3.5" />
                Dosya Seç
              </span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4">
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">Örnek Şablon İndir</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Hızlı test veya doğru format için hazır Türkçe CSV şablonumuzu kullanabilirsiniz.
                </p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={downloadTemplate}>
                <Download className="h-3.5 w-3.5" />
                Örnek CSV İndir
              </Button>
            </div>
          </>
        ) : (
          <>
            {/* File & Target Account Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
                <div>
                  <p className="text-xs font-semibold">{fileName}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {rawRows.length} satır · {headers.length} sütun algılandı
                  </p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="xs" onClick={resetState}>
                Farklı Dosya Seç
              </Button>
            </div>

            {/* Target Portfolio & Default Market */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <FieldLabel required>Hedef Portföy / Hesap</FieldLabel>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="input-base"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel>Varsayılan Piyasa Türü</FieldLabel>
                <select
                  value={defaultMarket}
                  onChange={(e) => setDefaultMarket(e.target.value as MarketType)}
                  className="input-base"
                >
                  {Object.entries(MARKET_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Column Mapping Grid */}
            <div>
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2.5">
                Sütun Eşleştirme (Column Mapping)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {FIELD_DEFINITIONS.map((f) => (
                  <div
                    key={f.key}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-2.5"
                  >
                    <label className="text-[11px] font-medium text-[var(--text-secondary)] block mb-1">
                      {f.label} {f.required && <span className="text-rose-400">*</span>}
                    </label>
                    <select
                      value={mapping[f.key] || ''}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [f.key]: e.target.value || undefined,
                        }))
                      }
                      className="input-base !py-1.5 !text-xs"
                    >
                      <option value="">— Eşleştirme Yok —</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Validation Summary */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-4 py-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
                <CheckCircle2 className="h-4 w-4" />
                {validTrades.length} geçerli işlem hazır
              </div>
              {invalidCount > 0 && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  {invalidCount} geçersiz satır atlanacak
                </div>
              )}
            </div>

            {/* Preview Table */}
            <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
              <div className="max-h-56 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[var(--bg-surface-alt)] sticky top-0 border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 px-3">Satır</th>
                      <th className="py-2 px-3">Durum</th>
                      <th className="py-2 px-3">Sembol</th>
                      <th className="py-2 px-3">Yön</th>
                      <th className="py-2 px-3">Giriş / Çıkış</th>
                      <th className="py-2 px-3 text-right">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {validatedRows.slice(0, 50).map((r) => (
                      <tr key={r.rowNumber} className={!r.valid ? 'bg-rose-500/5' : ''}>
                        <td className="py-2 px-3 font-num text-[var(--text-muted)]">#{r.rowNumber}</td>
                        <td className="py-2 px-3">
                          {r.valid ? (
                            <Badge variant="profit">Geçerli</Badge>
                          ) : (
                            <span className="text-[11px] text-rose-400">{r.errors.join(', ')}</span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-num font-semibold">{r.trade?.symbol || '—'}</td>
                        <td className="py-2 px-3 uppercase">{r.trade?.direction || '—'}</td>
                        <td className="py-2 px-3 font-num text-[var(--text-secondary)]">
                          {r.trade
                            ? `${r.trade.entryPrice} → ${r.trade.exitPrice ?? 'Açık'}`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-num font-semibold">
                          {r.trade ? formatUSD(r.trade.netPnl, { showSign: true }) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {validatedRows.length > 50 && (
                <div className="px-3 py-1.5 text-[11px] text-[var(--text-muted)] bg-[var(--bg-surface-alt)] border-t border-[var(--border-subtle)]">
                  Önizlemede ilk 50 satır gösteriliyor. Toplu kayıtta tüm {validTrades.length} geçerli işlem aktarılacaktır.
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <Button type="button" variant="ghost" onClick={handleClose}>
                İptal
              </Button>
              <Button
                type="button"
                loading={importing}
                disabled={validTrades.length === 0}
                onClick={handleImport}
              >
                {validTrades.length} Geçerli İşlemi İçe Aktar
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
