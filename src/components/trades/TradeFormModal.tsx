'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Square,
  Upload,
  Trash2,
  Image as ImageIcon,
  Calculator,
  BookOpenCheck,
  TrendingUp,
  TrendingDown,
  Minus,
  Compass,
  Zap,
  ClipboardPaste,
  ChevronDown,
  ChevronUp,
  Camera,
  Sparkles,
  Loader2,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { calculateTradeMetrics } from '@/lib/calculations';
import { uploadTradeScreenshot, deleteTradeScreenshot } from '@/lib/supabase/storage';
import { cn, formatPercent, formatRR, formatUSD, toDateInputValue } from '@/lib/format';
import {
  cleanExchangeSymbol,
  guessMarketTypeFromSymbol,
  parseQuickTradeText,
  parseTradingNumber,
} from '@/lib/trading-import';
import {
  analyzeChartScreenshot,
  formatAnalysisChips,
  prepareChartImage,
  type ChartVisionAnalysis,
  type PreparedChartImage,
} from '@/lib/chart-vision';
import { Badge, Button, FieldLabel, Modal } from '@/components/ui/Primitives';
import {
  MARKET_LABELS,
  type MarketType,
  type Trade,
  type TradeBias,
  type TradeDirection,
  type TradeInput,
  type TradeStatus,
} from '@/types';

const SYMBOL_SUGGESTIONS: Record<MarketType, string[]> = {
  crypto: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'],
  forex: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD'],
  us_stocks: ['NVDA', 'AAPL', 'TSLA', 'MSFT', 'SPY'],
  commodities: ['XAUUSD', 'XAGUSD', 'USOIL', 'NGAS'],
  indices: ['NQ1!', 'ES1!', 'MNQ1!', 'US30', 'DAX'],
};

interface TradeFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTrade?: Trade | null;
}

export function TradeFormModal({ open, onClose, editingTrade }: TradeFormModalProps) {
  const { profile, isDemoMode } = useAuth();
  const { accounts, tags, playbooks, selectedAccountId, addTrade, editTrade } = useData();
  const toast = useToast();

  const strategyTags = useMemo(() => tags.filter((t) => t.category === 'strategy'), [tags]);
  const emotionTags = useMemo(() => tags.filter((t) => t.category === 'emotion'), [tags]);
  const mistakeTags = useMemo(() => tags.filter((t) => t.category === 'mistake'), [tags]);

  const [accountId, setAccountId] = useState('');
  const [market, setMarket] = useState<MarketType>('crypto');
  const [symbol, setSymbol] = useState('');
  const [direction, setDirection] = useState<TradeDirection>('long');
  const [status, setStatus] = useState<TradeStatus>('closed');
  const [entryDate, setEntryDate] = useState('');
  const [exitDate, setExitDate] = useState('');
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [commission, setCommission] = useState('0');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [useContractMultiplier, setUseContractMultiplier] = useState(true);
  const [manualPnlOverride, setManualPnlOverride] = useState(false);
  const [customNetPnl, setCustomNetPnl] = useState('');

  const [strategy, setStrategy] = useState('');
  const [emotions, setEmotions] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [preTradeNotes, setPreTradeNotes] = useState('');
  const [postTradeNotes, setPostTradeNotes] = useState('');
  const [preBias, setPreBias] = useState<TradeBias | null>(null);
  const [postBias, setPostBias] = useState<TradeBias | null>(null);
  const [preBiasNote, setPreBiasNote] = useState('');
  const [postBiasNote, setPostBiasNote] = useState('');

  const [playbookId, setPlaybookId] = useState<string>('');
  const [checkedRuleIds, setCheckedRuleIds] = useState<string[]>([]);

  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotPath, setScreenshotPath] = useState<string | null>(null);
  const [preparedImage, setPreparedImage] = useState<PreparedChartImage | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [autoReadPhoto, setAutoReadPhoto] = useState(true);
  const [visionSummary, setVisionSummary] = useState<{
    notes: string;
    confidence: 'high' | 'medium' | 'low';
    warnings: string[];
    chips: string[];
    platform: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quickPasteOpen, setQuickPasteOpen] = useState(false);
  const [quickPasteText, setQuickPasteText] = useState('');
  const [quickMatched, setQuickMatched] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setError(null);
      setQuickPasteOpen(false);
      setQuickPasteText('');
      setQuickMatched([]);
      setPreparedImage(null);
      setAnalyzingImage(false);
      setVisionSummary(null);
      if (editingTrade) {
        setAccountId(editingTrade.accountId);
        setMarket(editingTrade.market);
        setSymbol(editingTrade.symbol);
        setDirection(editingTrade.direction);
        setStatus(editingTrade.status);
        setEntryDate(toDateInputValue(editingTrade.entryDate));
        setExitDate(toDateInputValue(editingTrade.exitDate));
        setEntryPrice(String(editingTrade.entryPrice));
        setExitPrice(editingTrade.exitPrice !== null ? String(editingTrade.exitPrice) : '');
        setQuantity(String(editingTrade.quantity));
        setCommission(String(editingTrade.commission ?? 0));
        setStopLoss(editingTrade.stopLoss !== null ? String(editingTrade.stopLoss) : '');
        setTakeProfit(editingTrade.takeProfit !== null ? String(editingTrade.takeProfit) : '');
        setStrategy(editingTrade.strategy || '');
        setEmotions(editingTrade.emotions || []);
        setMistakes(editingTrade.mistakes || []);
        setPreTradeNotes(editingTrade.preTradeNotes || '');
        setPostTradeNotes(editingTrade.postTradeNotes || '');
        setPreBias(editingTrade.preBias ?? null);
        setPostBias(editingTrade.postBias ?? null);
        setPreBiasNote(editingTrade.preBiasNote || '');
        setPostBiasNote(editingTrade.postBiasNote || '');
        setPlaybookId(editingTrade.playbookId || '');
        setCheckedRuleIds(editingTrade.checkedRuleIds || []);
        setScreenshotUrl(editingTrade.screenshotUrl || null);
        setScreenshotPath(editingTrade.screenshotPath || null);
        setManualPnlOverride(false);
        setCustomNetPnl(String(editingTrade.netPnl));
      } else {
        const defaultAcc =
          selectedAccountId !== 'all' ? selectedAccountId : accounts[0]?.id || '';
        const nowStr = toDateInputValue(new Date().toISOString());
        setAccountId(defaultAcc);
        setMarket('crypto');
        setSymbol('');
        setDirection('long');
        setStatus('closed');
        setEntryDate(nowStr);
        setExitDate(nowStr);
        setEntryPrice('');
        setExitPrice('');
        setQuantity('');
        setCommission('0');
        setStopLoss('');
        setTakeProfit('');
        setUseContractMultiplier(true);
        setManualPnlOverride(false);
        setCustomNetPnl('');
        setStrategy(strategyTags[0]?.name || '');
        setEmotions([]);
        setMistakes([]);
        setPreTradeNotes('');
        setPostTradeNotes('');
        setPreBias(null);
        setPostBias(null);
        setPreBiasNote('');
        setPostBiasNote('');
        setPlaybookId('');
        setCheckedRuleIds([]);
        setScreenshotUrl(null);
        setScreenshotPath(null);
      }
    });
    return () => {
      active = false;
    };
  }, [open, editingTrade, accounts, selectedAccountId, strategyTags]);

  const applyQuickImport = (rawText: string) => {
    const parsed = parseQuickTradeText(rawText);
    if (parsed.matchedFields.length === 0) {
      toast.warning(
        'Veri algılanamadı',
        'MT5 işlem satırı, TradingView pozisyon metni veya grafik linki yapıştırın.'
      );
      return;
    }
    if (parsed.symbol) setSymbol(parsed.symbol);
    if (parsed.market) setMarket(parsed.market);
    if (parsed.direction) setDirection(parsed.direction);
    if (parsed.status) setStatus(parsed.status);
    if (parsed.entryPrice !== undefined) setEntryPrice(String(parsed.entryPrice));
    if (parsed.exitPrice !== undefined) {
      setExitPrice(String(parsed.exitPrice));
      setStatus('closed');
    }
    if (parsed.stopLoss !== undefined) setStopLoss(String(parsed.stopLoss));
    if (parsed.takeProfit !== undefined) setTakeProfit(String(parsed.takeProfit));
    if (parsed.quantity !== undefined) setQuantity(String(parsed.quantity));
    if (parsed.commission !== undefined) setCommission(String(parsed.commission));
    if (parsed.entryDate) setEntryDate(toDateInputValue(parsed.entryDate));
    if (parsed.exitDate) setExitDate(toDateInputValue(parsed.exitDate));
    if (parsed.netPnl !== undefined) {
      setManualPnlOverride(true);
      setCustomNetPnl(String(parsed.netPnl));
    }
    setQuickMatched(parsed.matchedFields);
    const sourceLabel =
      parsed.source === 'metatrader5'
        ? 'MetaTrader 5'
        : parsed.source === 'tradingview'
          ? 'TradingView'
          : 'İşlem';
    toast.success(`${sourceLabel} verileri aktarıldı`, `${parsed.matchedFields.length} alan eksiksiz dolduruldu.`);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setQuickPasteText(clip);
        applyQuickImport(clip);
      } else {
        toast.info('Pano boş', 'Önce TradingView veya MetaTrader 5’ten metni kopyalayın.');
      }
    } catch {
      toast.info('Kutuya uzun basıp yapıştırın', 'Tarayıcı pano izni vermedi; metni aşağıdaki alana yapıştırabilirsiniz.');
    }
  };

  const parsedEntry = parseTradingNumber(entryPrice) ?? Number.NaN;
  const parsedExit =
    status === 'closed' && exitPrice.trim() !== '' ? parseTradingNumber(exitPrice) : null;
  const parsedQty = parseTradingNumber(quantity) ?? Number.NaN;
  const parsedCommission = Math.max(0, parseTradingNumber(commission) ?? 0);
  const parsedSL = stopLoss.trim() !== '' ? parseTradingNumber(stopLoss) : null;
  const parsedTP = takeProfit.trim() !== '' ? parseTradingNumber(takeProfit) : null;
  const parsedCustomPnl = customNetPnl.trim() !== '' ? parseTradingNumber(customNetPnl) : null;

  const calculated = useMemo(() => {
    if (!Number.isFinite(parsedEntry) || !Number.isFinite(parsedQty)) {
      return { grossPnl: 0, netPnl: 0, pnlPercent: 0, riskReward: null, plannedRR: null };
    }
    return calculateTradeMetrics({
      market,
      symbol,
      direction,
      entryPrice: parsedEntry,
      exitPrice: parsedExit,
      quantity: parsedQty,
      commission: parsedCommission,
      stopLoss: parsedSL,
      takeProfit: parsedTP,
      useContractMultiplier,
    });
  }, [
    market,
    symbol,
    direction,
    parsedEntry,
    parsedExit,
    parsedQty,
    parsedCommission,
    parsedSL,
    parsedTP,
    useContractMultiplier,
  ]);

  const effectiveNetPnl =
    manualPnlOverride && parsedCustomPnl !== null
      ? Number(parsedCustomPnl.toFixed(2))
      : calculated.netPnl;

  const selectedPlaybook = useMemo(
    () => playbooks.find((p) => p.id === playbookId) || null,
    [playbooks, playbookId]
  );

  const complianceScore = useMemo(() => {
    if (!selectedPlaybook || selectedPlaybook.rules.length === 0) return null;
    const validIds = new Set(selectedPlaybook.rules.map((r) => r.id));
    const matched = checkedRuleIds.filter((id) => validIds.has(id)).length;
    return Math.round((matched / selectedPlaybook.rules.length) * 100);
  }, [selectedPlaybook, checkedRuleIds]);

  const toggleItem = (list: string[], setList: (v: string[]) => void, value: string) => {
    if (list.includes(value)) setList(list.filter((i) => i !== value));
    else setList([...list, value]);
  };

  const applyVisionAnalysis = (analysis: ChartVisionAnalysis) => {
    if (analysis.symbol) setSymbol(analysis.symbol);
    if (analysis.market) setMarket(analysis.market);
    if (analysis.direction === 'long' || analysis.direction === 'short') {
      setDirection(analysis.direction);
    }
    if (analysis.entryPrice !== null) setEntryPrice(String(analysis.entryPrice));
    if (analysis.exitPrice !== null) {
      setExitPrice(String(analysis.exitPrice));
      setStatus('closed');
    } else if (analysis.status === 'open') {
      setStatus('open');
      setExitPrice('');
    }
    if (analysis.stopLoss !== null) setStopLoss(String(analysis.stopLoss));
    if (analysis.takeProfit !== null) setTakeProfit(String(analysis.takeProfit));
    if (analysis.quantity !== null) setQuantity(String(analysis.quantity));
    if (analysis.commission !== null) setCommission(String(analysis.commission));
    if (analysis.netPnl !== null) {
      setManualPnlOverride(true);
      setCustomNetPnl(String(analysis.netPnl));
    }

    const chips = formatAnalysisChips(analysis);
    const platformLabel =
      analysis.platform === 'metatrader5'
        ? 'MetaTrader 5'
        : analysis.platform === 'tradingview'
          ? 'TradingView'
          : 'Grafik';

    setVisionSummary({
      notes: analysis.notes,
      confidence: analysis.confidence,
      warnings: analysis.warnings,
      chips,
      platform: platformLabel,
    });

    if (chips.length > 0) {
      toast.success(
        `${platformLabel} fotoğrafı okundu`,
        `${chips.length} veri otomatik olarak dolduruldu.`
      );
    } else {
      toast.warning(
        'Net sayı tespit edilemedi',
        'Görsel eklendi ancak giriş/çıkış sayıları okunamadı; manuel girebilirsiniz.'
      );
    }
  };

  const runVisionScan = async (prepared: PreparedChartImage) => {
    setAnalyzingImage(true);
    setVisionSummary(null);
    try {
      const analysis = await analyzeChartScreenshot(prepared, 'trade');
      applyVisionAnalysis(analysis);
    } catch (err) {
      toast.warning(
        'Otomatik okuma tamamlanamadı',
        err instanceof Error ? err.message : 'Görsel eklendi; sayıları manuel girebilirsiniz.'
      );
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError(null);
    setVisionSummary(null);
    try {
      const prepared = await prepareChartImage(file);
      setPreparedImage(prepared);
      // Show crisp local preview immediately
      setScreenshotUrl(prepared.dataUrl);

      const uploadPromise = (async () => {
        if (!profile) return;
        try {
          if (screenshotPath) {
            await deleteTradeScreenshot(screenshotPath, isDemoMode);
          }
          const res = await uploadTradeScreenshot(profile.uid, prepared.normalizedFile, isDemoMode);
          setScreenshotUrl(res.url);
          setScreenshotPath(res.path);
        } catch (uploadErr) {
          toast.warning(
            'Görsel buluta kaydedilemedi',
            uploadErr instanceof Error
              ? uploadErr.message
              : 'Önizleme ve otomatik okuma devam ediyor.'
          );
        }
      })();

      const scanPromise = autoReadPhoto ? runVisionScan(prepared) : Promise.resolve();
      await Promise.all([uploadPromise, scanPromise]);

      if (!autoReadPhoto) {
        toast.success('Grafik görseli eklendi');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Görsel işlenemedi.';
      setError(msg);
      toast.error('Görsel hatası', msg);
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = async () => {
    if (screenshotPath) {
      await deleteTradeScreenshot(screenshotPath, isDemoMode);
    }
    setScreenshotUrl(null);
    setScreenshotPath(null);
    setPreparedImage(null);
    setVisionSummary(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!accountId) {
      setError('Lütfen bir portföy / hesap seçin.');
      return;
    }
    if (!symbol.trim()) {
      setError('Lütfen sembol veya parite girin (örn. BTCUSDT, EURUSD, AAPL).');
      return;
    }
    if (!entryDate) {
      setError('Lütfen giriş tarihini girin.');
      return;
    }
    if (!Number.isFinite(parsedEntry) || parsedEntry <= 0) {
      setError('Geçerli ve sıfırdan büyük bir giriş fiyatı girin.');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Geçerli ve sıfırdan büyük bir miktar / lot girin.');
      return;
    }
    if (status === 'closed') {
      if (parsedExit === null || !Number.isFinite(parsedExit) || parsedExit <= 0) {
        setError('Kapalı işlemler için geçerli bir çıkış fiyatı girmelisiniz.');
        return;
      }
    }

    const cleanSym = cleanExchangeSymbol(symbol);
    const payload: TradeInput = {
      accountId,
      market,
      symbol: cleanSym || symbol.trim().toUpperCase(),
      direction,
      status,
      entryDate: new Date(entryDate).toISOString(),
      exitDate: status === 'closed' && exitDate ? new Date(exitDate).toISOString() : status === 'closed' ? new Date(entryDate).toISOString() : null,
      entryPrice: parsedEntry,
      exitPrice: status === 'closed' ? parsedExit : null,
      quantity: parsedQty,
      commission: Math.max(0, parsedCommission),
      stopLoss: parsedSL && parsedSL > 0 ? parsedSL : null,
      takeProfit: parsedTP && parsedTP > 0 ? parsedTP : null,
      netPnl: status === 'closed' ? effectiveNetPnl : 0,
      pnlPercent: status === 'closed' ? calculated.pnlPercent : 0,
      riskReward: calculated.riskReward,
      plannedRR: calculated.plannedRR,
      strategy: strategy.trim(),
      emotions,
      mistakes,
      preTradeNotes: preTradeNotes.trim(),
      postTradeNotes: postTradeNotes.trim(),
      preBias,
      postBias,
      preBiasNote: preBiasNote.trim(),
      postBiasNote: postBiasNote.trim(),
      screenshotUrl,
      screenshotPath,
      playbookId: playbookId || null,
      checkedRuleIds: selectedPlaybook ? checkedRuleIds : [],
      ruleComplianceScore: complianceScore,
    };

    setSaving(true);
    try {
      if (editingTrade) {
        await editTrade(editingTrade.id, payload);
        toast.success('İşlem güncellendi', `${payload.symbol} kaydı başarıyla güncellendi.`);
      } else {
        await addTrade(payload);
        toast.success('Yeni işlem kaydedildi', `${payload.symbol} günlüğünüze eklendi.`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'İşlem kaydedilemedi.';
      setError(msg);
      toast.error('Kayıt hatası', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTrade ? `İşlemi Düzenle — ${editingTrade.symbol}` : 'Yeni İşlem Kaydı Ekle'}
      subtitle="USD bazında otomatik Net P&L, yüzde getiri ve R:R hesaplamalı işlem formu"
      size="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
            {error}
          </div>
        )}

        {/* Prominent Chart Photo Upload + AI Vision Auto-Read */}
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-7 w-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Camera className="h-4 w-4 text-sky-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <span>Grafik Fotoğrafı Ekle &amp; Otomatik Oku</span>
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[9px] font-bold text-sky-400">
                    <Sparkles className="h-2.5 w-2.5" />
                    AI
                  </span>
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">
                  TradingView veya MetaTrader 5 ekran görüntüsü ekle — giriş, çıkış, SL, TP ve lot otomatik dolsun
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[var(--text-secondary)] cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={autoReadPhoto}
                onChange={(e) => setAutoReadPhoto(e.target.checked)}
                className="rounded accent-sky-500"
              />
              <span>Sayıları otomatik oku</span>
            </label>
          </div>

          {screenshotUrl ? (
            <div className="space-y-2.5">
              <div className="relative rounded-xl border border-[var(--border-subtle)] bg-black/30 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screenshotUrl}
                  alt="İşlem grafiği önizleme"
                  className="w-full max-h-56 object-contain"
                />
                {(analyzingImage || uploadingImage) && (
                  <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 p-4 text-center">
                    <Loader2 className="h-6 w-6 text-sky-400 animate-spin" />
                    <p className="text-xs font-bold text-white">
                      {analyzingImage
                        ? 'Grafik fotoğrafından sayılar okunuyor...'
                        : 'Grafik fotoğrafı yükleniyor...'}
                    </p>
                    <p className="text-[10px] text-slate-300">
                      Sembol, yön, giriş, çıkış, SL, TP ve lot tespit ediliyor
                    </p>
                  </div>
                )}
              </div>

              {visionSummary && (
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-semibold text-emerald-400 inline-flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      {visionSummary.platform} Otomatik Okundu
                    </span>
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[9px] font-bold',
                        visionSummary.confidence === 'high'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : visionSummary.confidence === 'medium'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-rose-500/15 text-rose-400'
                      )}
                    >
                      {visionSummary.confidence === 'high'
                        ? 'Yüksek Doğruluk'
                        : visionSummary.confidence === 'medium'
                          ? 'Orta Doğruluk — Kontrol Et'
                          : 'Düşük Netlik — Kontrol Et'}
                    </span>
                  </div>
                  {visionSummary.notes && (
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      {visionSummary.notes}
                    </p>
                  )}
                  {visionSummary.chips.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {visionSummary.chips.map((c) => (
                        <span
                          key={c}
                          className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-num font-semibold text-emerald-300"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                  {visionSummary.warnings.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {visionSummary.warnings.map((w) => (
                        <p
                          key={w}
                          className="text-[10px] text-amber-400 flex items-start gap-1"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
                  Grafik eklendi
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {preparedImage && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      disabled={analyzingImage}
                      onClick={() => void runVisionScan(preparedImage)}
                    >
                      <RefreshCw className={cn('h-3 w-3', analyzingImage && 'animate-spin')} />
                      <span>Fotoğraftan Tekrar Oku</span>
                    </Button>
                  )}
                  <label className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer">
                    <Upload className="h-3 w-3" />
                    <span>Değiştir</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploadingImage || analyzingImage}
                      className="hidden"
                    />
                  </label>
                  <Button type="button" variant="danger" size="xs" onClick={handleRemoveImage}>
                    <Trash2 className="h-3 w-3" />
                    <span>Sil</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <label className="flex flex-col sm:flex-row items-center justify-center gap-2.5 rounded-xl border border-dashed border-sky-500/40 bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-hover)]/70 py-4 px-4 cursor-pointer transition-colors">
              <div className="flex items-center gap-2 text-sky-400 font-semibold text-xs">
                <Upload className="h-4 w-4" />
                <span>
                  {uploadingImage || analyzingImage
                    ? 'Grafik hazırlanıyor...'
                    : 'Grafik Fotoğrafı Seç (Galeri / Ekran Görüntüsü)'}
                </span>
              </div>
              <span className="text-[10px] text-[var(--text-muted)]">
                iPhone HEIC, PNG, JPG, WEBP destekli
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                disabled={uploadingImage || analyzingImage}
                className="hidden"
              />
            </label>
          )}
        </div>

        {/* TradingView / MetaTrader 5 Quick Import */}
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] overflow-hidden">
          <button
            type="button"
            onClick={() => setQuickPasteOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-emerald-500/[0.06] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-6 w-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Zap className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  TradingView / MetaTrader 5 Hızlı Aktar
                </p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">
                  MT5 satırı, iPhone işlem özeti veya TV pozisyon metnini yapıştır — giriş/çıkış eksiksiz dolsun
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-semibold text-emerald-500">
              <span className="hidden sm:inline">{quickPasteOpen ? 'Gizle' : 'Aç'}</span>
              {quickPasteOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </div>
          </button>

          {quickPasteOpen && (
            <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-emerald-500/15">
              <textarea
                rows={3}
                value={quickPasteText}
                onChange={(e) => setQuickPasteText(e.target.value)}
                placeholder={`Örn. MT5: XAUUSD, sell 0.50\n3 594.33 → 3 582.10  S/L: 3 596.33  T/P: 3 541.81\nÖrn. TV: BINANCE:BTCUSDT Long Giriş: 50.250,50 SL: 49.800 TP: 52.100,25`}
                className="input-base !text-xs font-num w-full resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => applyQuickImport(quickPasteText)}
                    disabled={!quickPasteText.trim()}
                  >
                    <Zap className="h-3 w-3" />
                    <span>Verileri Doldur</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => void handlePasteFromClipboard()}
                  >
                    <ClipboardPaste className="h-3 w-3" />
                    <span>Panodan Yapıştır</span>
                  </Button>
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">
                  Nokta, virgül ve boşluklu tüm ondalıklar korunur
                </span>
              </div>

              {quickMatched.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {quickMatched.map((item) => (
                    <span
                      key={item}
                      className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-num font-semibold text-emerald-400"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 1: Core Setup */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <FieldLabel required>Portföy / Hesap</FieldLabel>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="input-base"
              required
            >
              <option value="">Hesap seçin...</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel required>Piyasa Türü</FieldLabel>
            <select
              value={market}
              onChange={(e) => setMarket(e.target.value as MarketType)}
              className="input-base"
            >
              {Object.entries(MARKET_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel required>Sembol / Parite</FieldLabel>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              onBlur={() => {
                if (symbol.includes(':') || symbol.includes('.')) {
                  const cleaned = cleanExchangeSymbol(symbol);
                  if (cleaned) {
                    setSymbol(cleaned);
                    setMarket(guessMarketTypeFromSymbol(cleaned));
                  }
                }
              }}
              placeholder="BTCUSDT, EURUSD, AAPL..."
              className="input-base font-num uppercase"
              required
            />
            <div className="flex flex-wrap gap-1 mt-1.5">
              {SYMBOL_SUGGESTIONS[market].slice(0, 4).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSymbol(s)}
                  className="text-[10px] font-num px-1.5 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <FieldLabel required>Yön &amp; Durum</FieldLabel>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setDirection('long')}
                className={cn(
                  'h-9 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                  direction === 'long'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                )}
              >
                LONG
              </button>
              <button
                type="button"
                onClick={() => setDirection('short')}
                className={cn(
                  'h-9 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                  direction === 'short'
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                    : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                )}
              >
                SHORT
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 mt-1.5">
              <button
                type="button"
                onClick={() => setStatus('closed')}
                className={cn(
                  'h-7 rounded-md text-[11px] font-medium border cursor-pointer',
                  status === 'closed'
                    ? 'bg-[var(--bg-hover)] border-[var(--border-strong)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)]'
                )}
              >
                Kapalı İşlem
              </button>
              <button
                type="button"
                onClick={() => setStatus('open')}
                className={cn(
                  'h-7 rounded-md text-[11px] font-medium border cursor-pointer',
                  status === 'open'
                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                    : 'border-transparent text-[var(--text-muted)]'
                )}
              >
                Açık İşlem
              </button>
            </div>
          </div>
        </div>

        {/* Section 2: Dates & Prices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <FieldLabel required>Giriş Tarihi ve Saati</FieldLabel>
            <input
              type="datetime-local"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="input-base font-num text-xs"
              required
            />
          </div>

          <div>
            <FieldLabel hint={status === 'open' ? 'Açık işlem' : undefined}>
              Çıkış Tarihi ve Saati
            </FieldLabel>
            <input
              type="datetime-local"
              value={exitDate}
              onChange={(e) => setExitDate(e.target.value)}
              disabled={status === 'open'}
              className="input-base font-num text-xs"
            />
          </div>

          <div>
            <FieldLabel required>Giriş Fiyatı ($)</FieldLabel>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={entryPrice}
              onChange={(e) => setEntryPrice(e.target.value)}
              placeholder="3594.33 veya 50.250,50"
              className="input-base font-num"
              required
            />
          </div>

          <div>
            <FieldLabel required={status === 'closed'}>Çıkış Fiyatı ($)</FieldLabel>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={exitPrice}
              onChange={(e) => setExitPrice(e.target.value)}
              disabled={status === 'open'}
              placeholder={status === 'open' ? 'Açık' : '3582.10'}
              className="input-base font-num"
              required={status === 'closed'}
            />
          </div>

          <div>
            <FieldLabel required hint={market === 'forex' ? 'Standart lot' : 'Adet / Kontrat'}>
              Miktar / Lot
            </FieldLabel>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0.50"
              className="input-base font-num"
              required
            />
          </div>

          <div>
            <FieldLabel hint="USD">Komisyon / Ücret</FieldLabel>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              placeholder="0.00"
              className="input-base font-num"
            />
          </div>

          <div>
            <FieldLabel>Stop Loss (SL)</FieldLabel>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              placeholder="Opsiyonel"
              className="input-base font-num"
            />
          </div>

          <div>
            <FieldLabel>Take Profit (TP)</FieldLabel>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={takeProfit}
              onChange={(e) => setTakeProfit(e.target.value)}
              placeholder="Opsiyonel"
              className="input-base font-num"
            />
          </div>
        </div>

        {/* Live Calculation Summary Banner */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Calculator className="h-3.5 w-3.5 text-emerald-500" />
              Otomatik Hesaplama Özeti (USD)
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              {(market === 'forex' || market === 'commodities' || market === 'indices') && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useContractMultiplier}
                    onChange={(e) => setUseContractMultiplier(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Standart Kontrat Çarpanı
                </label>
              )}
              {status === 'closed' && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={manualPnlOverride}
                    onChange={(e) => {
                      setManualPnlOverride(e.target.checked);
                      if (e.target.checked && customNetPnl === '') {
                        setCustomNetPnl(String(calculated.netPnl));
                      }
                    }}
                    className="accent-emerald-500"
                  />
                  Net P&amp;L Manuel Düzenle
                </label>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Net Kâr / Zarar</span>
              {manualPnlOverride && status === 'closed' ? (
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={customNetPnl}
                  onChange={(e) => setCustomNetPnl(e.target.value)}
                  className="input-base font-num !py-1 mt-1 text-sm font-bold"
                />
              ) : (
                <span
                  className={cn(
                    'font-num text-base font-bold mt-0.5 block',
                    effectiveNetPnl > 0
                      ? 'text-emerald-500'
                      : effectiveNetPnl < 0
                        ? 'text-rose-400'
                        : 'text-[var(--text-primary)]'
                  )}
                >
                  {status === 'open' ? 'Açık' : formatUSD(effectiveNetPnl, { showSign: true })}
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Fiyat Değişimi (%)</span>
              <span
                className={cn(
                  'font-num text-base font-bold mt-0.5 block',
                  calculated.pnlPercent > 0
                    ? 'text-emerald-500'
                    : calculated.pnlPercent < 0
                      ? 'text-rose-400'
                      : 'text-[var(--text-primary)]'
                )}
              >
                {status === 'open' ? '—' : formatPercent(calculated.pnlPercent, { showSign: true })}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Gerçekleşen R:R</span>
              <span className="font-num text-base font-bold mt-0.5 block text-[var(--text-primary)]">
                {formatRR(calculated.riskReward)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Planlanan R:R</span>
              <span className="font-num text-base font-bold mt-0.5 block text-sky-400">
                {formatRR(calculated.plannedRR)}
              </span>
            </div>
          </div>
        </div>

        {/* Section 3: Strategy, Emotions, Mistakes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <FieldLabel>Strateji Etiketi</FieldLabel>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              className="input-base"
            >
              <option value="">Strateji seçin...</option>
              {strategyTags.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel>Duygu / Psikoloji Etiketleri</FieldLabel>
            <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] min-h-[42px]">
              {emotionTags.map((t) => {
                const active = emotions.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleItem(emotions, setEmotions, t.name)}
                    className={cn(
                      'px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer',
                      active
                        ? 'bg-sky-500/18 border-sky-500/40 text-sky-300'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <FieldLabel>Hata Etiketleri</FieldLabel>
            <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] min-h-[42px]">
              {mistakeTags.map((t) => {
                const active = mistakes.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleItem(mistakes, setMistakes, t.name)}
                    className={cn(
                      'px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer',
                      active
                        ? 'bg-rose-500/18 border-rose-500/40 text-rose-300'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Section 4: Playbook Rule Compliance Checklist */}
        {playbooks.length > 0 && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="h-4 w-4 text-emerald-500" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Playbook Kural Kontrol Listesi
                </span>
              </div>
              {complianceScore !== null && (
                <Badge variant={complianceScore >= 80 ? 'profit' : complianceScore >= 50 ? 'warning' : 'loss'}>
                  Uyum Skoru: %{complianceScore}
                </Badge>
              )}
            </div>

            <select
              value={playbookId}
              onChange={(e) => {
                setPlaybookId(e.target.value);
                setCheckedRuleIds([]);
              }}
              className="input-base mb-3"
            >
              <option value="">Playbook seçin (opsiyonel)...</option>
              {playbooks.map((pb) => (
                <option key={pb.id} value={pb.id}>
                  {pb.name} ({pb.rules.length} kural)
                </option>
              ))}
            </select>

            {selectedPlaybook && selectedPlaybook.rules.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedPlaybook.rules.map((rule) => {
                  const checked = checkedRuleIds.includes(rule.id);
                  return (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => toggleItem(checkedRuleIds, setCheckedRuleIds, rule.id)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border p-2.5 text-left text-xs transition-colors cursor-pointer',
                        checked
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--text-primary)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="h-4 w-4 text-[var(--text-muted)] shrink-0 mt-0.5" />
                      )}
                      <span>{rule.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Section 4.5: Pre-Trade & Post-Trade Bias */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-emerald-500" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Piyasa Yönü (Öncesi Bias &amp; Sonrası Bias)
              </span>
            </div>
            {preBias && postBias && (
              <Badge variant={preBias === postBias ? 'profit' : 'warning'}>
                {preBias === postBias ? 'Bias İsabetli' : 'Bias Değişti'}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Öncesi Bias */}
            <div className="space-y-2">
              <FieldLabel>Öncesi Bias (İşlem Öncesi Beklenti)</FieldLabel>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      value: 'bullish' as TradeBias,
                      label: 'Bullish',
                      sub: 'Yükseliş',
                      icon: TrendingUp,
                      activeCls: 'bg-emerald-500/18 border-emerald-500/45 text-emerald-400',
                    },
                    {
                      value: 'bearish' as TradeBias,
                      label: 'Bearish',
                      sub: 'Düşüş',
                      icon: TrendingDown,
                      activeCls: 'bg-rose-500/18 border-rose-500/45 text-rose-400',
                    },
                    {
                      value: 'neutral' as TradeBias,
                      label: 'Nötr',
                      sub: 'Yatay',
                      icon: Minus,
                      activeCls: 'bg-amber-500/18 border-amber-500/45 text-amber-400',
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = preBias === opt.value;
                  return (
                    <button
                      key={`pre-${opt.value}`}
                      type="button"
                      onClick={() => setPreBias(active ? null : opt.value)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-0.5 rounded-lg border py-2 px-1.5 text-center transition-all cursor-pointer',
                        active
                          ? opt.activeCls
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-bold leading-tight">{opt.label}</span>
                      <span className="text-[9px] opacity-80">{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={preBiasNote}
                onChange={(e) => setPreBiasNote(e.target.value)}
                maxLength={500}
                placeholder="Öncesi Bias notu (örn. D1/H4 yapı yukarı, likidite üstte...)"
                className="input-base !text-xs"
              />
            </div>

            {/* Sonrası Bias */}
            <div className="space-y-2">
              <FieldLabel>Sonrası Bias (İşlem Sonrası Gerçekleşen)</FieldLabel>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      value: 'bullish' as TradeBias,
                      label: 'Bullish',
                      sub: 'Yükseliş',
                      icon: TrendingUp,
                      activeCls: 'bg-emerald-500/18 border-emerald-500/45 text-emerald-400',
                    },
                    {
                      value: 'bearish' as TradeBias,
                      label: 'Bearish',
                      sub: 'Düşüş',
                      icon: TrendingDown,
                      activeCls: 'bg-rose-500/18 border-rose-500/45 text-rose-400',
                    },
                    {
                      value: 'neutral' as TradeBias,
                      label: 'Nötr',
                      sub: 'Yatay',
                      icon: Minus,
                      activeCls: 'bg-amber-500/18 border-amber-500/45 text-amber-400',
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = postBias === opt.value;
                  return (
                    <button
                      key={`post-${opt.value}`}
                      type="button"
                      onClick={() => setPostBias(active ? null : opt.value)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-0.5 rounded-lg border py-2 px-1.5 text-center transition-all cursor-pointer',
                        active
                          ? opt.activeCls
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-bold leading-tight">{opt.label}</span>
                      <span className="text-[9px] opacity-80">{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={postBiasNote}
                onChange={(e) => setPostBiasNote(e.target.value)}
                maxLength={500}
                placeholder="Sonrası Bias notu (örn. Beklendiği gibi yukarı kırdı / tersine döndü...)"
                className="input-base !text-xs"
              />
            </div>
          </div>
        </div>

        {/* Section 5: Notes & Screenshot */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <FieldLabel>İşlem Öncesi Analiz / Plan Notları</FieldLabel>
            <textarea
              rows={3}
              value={preTradeNotes}
              onChange={(e) => setPreTradeNotes(e.target.value)}
              placeholder="Giriş gerekçesi, üst zaman dilimi yapısı, beklenen senaryo..."
              className="input-base resize-none"
            />
          </div>
          <div>
            <FieldLabel>İşlem Sonrası Değerlendirme Notları</FieldLabel>
            <textarea
              rows={3}
              value={postTradeNotes}
              onChange={(e) => setPostTradeNotes(e.target.value)}
              placeholder="Neler doğru yapıldı, ne geliştirilebilir, çıkarılan ders..."
              className="input-base resize-none"
            />
          </div>
        </div>

        {/* Submit Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button type="button" variant="ghost" onClick={onClose}>
            İptal
          </Button>
          <Button type="submit" loading={saving || uploadingImage || analyzingImage}>
            {editingTrade ? 'Değişiklikleri Kaydet' : 'İşlemi Kaydet'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
