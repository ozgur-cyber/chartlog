'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Crown,
  ExternalLink,
  Filter,
  Heart,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageCircle,
  Minus,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { UserAvatar } from '@/components/ui/UserAvatar';
import {
  addCommunityComment,
  createCommunityPost,
  deleteCommunityComment,
  deleteCommunityPost,
  editCommunityComment,
  editCommunityPost,
  fetchCommunityPosts,
  formatCommunityRelativeTime,
  POPULAR_COMMUNITY_SYMBOLS,
  POST_TYPE_META,
  SETUP_STATUS_META,
  toggleCommunityLike,
  toggleCommunityPin,
  updateCommunitySetupStatus,
  type CommunityDirection,
  type CommunityPost,
  type CommunityPostType,
  type CommunityTimeframe,
  type SetupStatus,
} from '@/lib/community';
import { fetchLivePrices, formatLivePrice, lookupLivePrice } from '@/lib/live-prices';
import { cn, formatPercent, formatRR, formatUSD } from '@/lib/format';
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
  uploadCommunityChartImage,
  type ChartVisionAnalysis,
  type PreparedChartImage,
} from '@/lib/chart-vision';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { MARKET_LABELS, type MarketType, type Trade } from '@/types';

const TIMEFRAMES: CommunityTimeframe[] = ['5m', '15m', '1H', '4H', '1D', '1W'];

function formatExactPrice(val: number, minDecimals = 2): string {
  const s = String(val);
  if (s.includes('e-') || s.includes('E-')) {
    return val.toFixed(8).replace(/0+$/, '');
  }
  const dotIdx = s.indexOf('.');
  const actualDecimals = dotIdx >= 0 ? Math.min(8, s.length - dotIdx - 1) : 0;
  return formatLivePrice(val, Math.max(minDecimals, actualDecimals));
}

export default function CommunityPage() {
  const { profile, isDemoMode } = useAuth();
  const { trades } = useData();
  const toast = useToast();

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [typeFilter, setTypeFilter] = useState<'all' | CommunityPostType>('all');
  const [symbolFilter, setSymbolFilter] = useState<string>('all');
  const [marketFilter, setMarketFilter] = useState<'all' | MarketType>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | CommunityDirection>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Composer Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [postType, setPostType] = useState<CommunityPostType>('setup');
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [market, setMarket] = useState<MarketType>('crypto');
  const [direction, setDirection] = useState<CommunityDirection>('long');
  const [timeframe, setTimeframe] = useState<CommunityTimeframe>('4H');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [resultText, setResultText] = useState('');
  const [hideUsdAmount, setHideUsdAmount] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [chartUrl, setChartUrl] = useState('');
  const [quickPasteOpen, setQuickPasteOpen] = useState(false);
  const [quickPasteText, setQuickPasteText] = useState('');
  const [quickMatched, setQuickMatched] = useState<string[]>([]);
  const [composerImagePreview, setComposerImagePreview] = useState<string | null>(null);
  const [composerPreparedImage, setComposerPreparedImage] = useState<PreparedChartImage | null>(null);
  const [composerUploadedImageUrl, setComposerUploadedImageUrl] = useState<string | null>(null);
  const [autoReadPhoto, setAutoReadPhoto] = useState(true);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [visionSummary, setVisionSummary] = useState<{
    notes: string;
    confidence: 'high' | 'medium' | 'low';
    warnings: string[];
    chips: string[];
    platform: string;
  } | null>(null);

  // Fullscreen chart image lightbox
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  // Delete confirmation dialog state (prevents accidental tap-to-delete on mobile)
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'post'; postId: string; label: string }
    | { kind: 'comment'; postId: string; commentId: string; label: string }
    | null
  >(null);

  // Comments UI state
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Inline comment edit state
  const [editingCommentKey, setEditingCommentKey] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  // Post edit modal state
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editEntry, setEditEntry] = useState('');
  const [editExit, setEditExit] = useState('');
  const [editSl, setEditSl] = useState('');
  const [editTp, setEditTp] = useState('');
  const [editResult, setEditResult] = useState('');
  const [editChartUrl, setEditChartUrl] = useState('');
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [editPreparedImage, setEditPreparedImage] = useState<PreparedChartImage | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadFeed = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const list = await fetchCommunityPosts();
      setPosts(list);

      const postSymbols = Array.from(new Set(list.map((p) => p.symbol))).slice(0, 12);
      const liveData = await fetchLivePrices(postSymbols).catch(() => null);
      if (liveData?.priceMap) {
        setPriceMap(liveData.priceMap);
      }
    } catch (err) {
      if (isManual) {
        toast.error(
          'Topluluk yüklenemedi',
          err instanceof Error ? err.message : 'Lütfen tekrar deneyin.'
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const list = await fetchCommunityPosts();
        if (!active) return;
        setPosts(list);

        const postSymbols = Array.from(new Set(list.map((p) => p.symbol))).slice(0, 12);
        const liveData = await fetchLivePrices(postSymbols).catch(() => null);
        if (active && liveData?.priceMap) {
          setPriceMap(liveData.priceMap);
        }
      } catch {
        // Silent initial retry
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  // Dynamic symbol chip list (popular + any symbols present in feed)
  const symbolChips = useMemo(() => {
    const set = new Set<string>(POPULAR_COMMUNITY_SYMBOLS);
    for (const p of posts) {
      if (p.symbol) set.add(p.symbol);
    }
    return Array.from(set);
  }, [posts]);

  // Filtered feed
  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (symbolFilter !== 'all' && p.symbol !== symbolFilter) return false;
      if (marketFilter !== 'all' && p.market !== marketFilter) return false;
      if (directionFilter !== 'all' && p.direction !== directionFilter) return false;
      if (q) {
        const hay = `${p.symbol} ${p.title} ${p.body} ${p.authorUsername} ${MARKET_LABELS[p.market] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, typeFilter, symbolFilter, marketFilter, directionFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      all: posts.length,
      bias: posts.filter((p) => p.type === 'bias').length,
      setup: posts.filter((p) => p.type === 'setup').length,
      trade: posts.filter((p) => p.type === 'trade').length,
    }),
    [posts]
  );

  const hasActiveFilter =
    typeFilter !== 'all' ||
    symbolFilter !== 'all' ||
    marketFilter !== 'all' ||
    directionFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setTypeFilter('all');
    setSymbolFilter('all');
    setMarketFilter('all');
    setDirectionFilter('all');
    setSearchQuery('');
  };

  // Auto-computed R:R preview inside composer (exact comma/dot/space number parsing)
  const composerPlannedRR = useMemo(() => {
    const en = parseTradingNumber(entryPrice);
    const sl = parseTradingNumber(stopLoss);
    const tp = parseTradingNumber(takeProfit);
    if (en === null || sl === null || tp === null || en <= 0 || sl <= 0 || tp <= 0) {
      return null;
    }
    if (direction === 'neutral') return null;
    const sign = direction === 'long' ? 1 : -1;
    const risk = Math.abs(en - sl);
    const reward = (tp - en) * sign;
    if (risk <= 0 || reward <= 0) return null;
    return Number((reward / risk).toFixed(2));
  }, [entryPrice, stopLoss, takeProfit, direction]);

  const applyCommunityQuickImport = (rawText: string) => {
    const parsed = parseQuickTradeText(rawText);
    if (parsed.matchedFields.length === 0) {
      toast.warning(
        'Veri algılanamadı',
        'MT5 işlem özeti, TradingView pozisyon metni veya grafik linki yapıştırın.'
      );
      return;
    }
    if (parsed.symbol) setSymbol(parsed.symbol);
    if (parsed.market) setMarket(parsed.market);
    if (parsed.direction) setDirection(parsed.direction);
    if (parsed.timeframe) setTimeframe(parsed.timeframe);
    if (parsed.entryPrice !== undefined) setEntryPrice(String(parsed.entryPrice));
    if (parsed.exitPrice !== undefined) setExitPrice(String(parsed.exitPrice));
    if (parsed.stopLoss !== undefined) setStopLoss(String(parsed.stopLoss));
    if (parsed.takeProfit !== undefined) setTakeProfit(String(parsed.takeProfit));
    if (parsed.chartUrl) setChartUrl(parsed.chartUrl);

    if (parsed.exitPrice !== undefined || parsed.netPnl !== undefined) {
      setPostType('trade');
      if (parsed.netPnl !== undefined && !hideUsdAmount) {
        setResultText(formatUSD(parsed.netPnl, { showSign: true }));
      }
    } else if (
      parsed.entryPrice !== undefined ||
      parsed.stopLoss !== undefined ||
      parsed.takeProfit !== undefined
    ) {
      if (postType === 'bias') setPostType('setup');
    }

    if (!title.trim() && parsed.symbol) {
      const dirText =
        parsed.direction === 'short' ? 'Short' : parsed.direction === 'long' ? 'Long' : 'Analiz';
      const tfPart = parsed.timeframe ? ` ${parsed.timeframe}` : '';
      setTitle(
        parsed.exitPrice !== undefined
          ? `${parsed.symbol}${tfPart} ${dirText} İşlemi`
          : `${parsed.symbol}${tfPart} ${dirText} Kurulumu`
      );
    }

    setQuickMatched(parsed.matchedFields);
    const sourceLabel =
      parsed.source === 'metatrader5'
        ? 'MetaTrader 5'
        : parsed.source === 'tradingview'
          ? 'TradingView'
          : 'Veri';
    toast.success(`${sourceLabel} verileri aktarıldı`, `${parsed.matchedFields.length} alan eksiksiz dolduruldu.`);
  };

  const handleCommunityClipboardPaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setQuickPasteText(clip);
        applyCommunityQuickImport(clip);
      } else {
        toast.info('Pano boş', 'Önce TradingView veya MetaTrader 5’ten metni kopyalayın.');
      }
    } catch {
      toast.info('Kutuya uzun basıp yapıştırın', 'Tarayıcı pano izni vermedi; metni aşağıdaki alana yapıştırabilirsiniz.');
    }
  };

  const applyCommunityVision = (analysis: ChartVisionAnalysis) => {
    if (analysis.symbol) setSymbol(analysis.symbol);
    if (analysis.market) setMarket(analysis.market);
    if (analysis.direction) setDirection(analysis.direction);
    if (analysis.timeframe) setTimeframe(analysis.timeframe);
    if (analysis.entryPrice !== null) setEntryPrice(String(analysis.entryPrice));
    if (analysis.exitPrice !== null) setExitPrice(String(analysis.exitPrice));
    if (analysis.stopLoss !== null) setStopLoss(String(analysis.stopLoss));
    if (analysis.takeProfit !== null) setTakeProfit(String(analysis.takeProfit));

    if (analysis.exitPrice !== null || analysis.netPnl !== null) {
      setPostType('trade');
      if (analysis.netPnl !== null && !hideUsdAmount) {
        setResultText(formatUSD(analysis.netPnl, { showSign: true }));
      }
    } else if (
      analysis.entryPrice !== null ||
      analysis.stopLoss !== null ||
      analysis.takeProfit !== null
    ) {
      if (postType === 'bias') setPostType('setup');
    }

    if (!title.trim() && analysis.symbol) {
      const dirText =
        analysis.direction === 'short'
          ? 'Short'
          : analysis.direction === 'long'
            ? 'Long'
            : 'Analiz';
      const tfPart = analysis.timeframe ? ` ${analysis.timeframe}` : '';
      setTitle(
        analysis.exitPrice !== null
          ? `${analysis.symbol}${tfPart} ${dirText} İşlemi`
          : `${analysis.symbol}${tfPart} ${dirText} Kurulumu`
      );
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
        `${chips.length} veri otomatik dolduruldu.`
      );
    } else {
      toast.warning(
        'Net sayı tespit edilemedi',
        'Grafik fotoğrafı eklendi; sayıları manuel girebilirsiniz.'
      );
    }
  };

  const runCommunityVisionScan = async (prepared: PreparedChartImage) => {
    setAnalyzingPhoto(true);
    setVisionSummary(null);
    try {
      const analysis = await analyzeChartScreenshot(prepared, 'community');
      applyCommunityVision(analysis);
    } catch (err) {
      toast.warning(
        'Otomatik okuma tamamlanamadı',
        err instanceof Error ? err.message : 'Grafik fotoğrafı eklendi; sayıları manuel girebilirsiniz.'
      );
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const handleComposerPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVisionSummary(null);
    try {
      const prepared = await prepareChartImage(file);
      setComposerPreparedImage(prepared);
      setComposerImagePreview(prepared.dataUrl);
      setComposerUploadedImageUrl(null);
      if (autoReadPhoto) {
        await runCommunityVisionScan(prepared);
      } else {
        toast.success('Grafik fotoğrafı eklendi');
      }
    } catch (err) {
      toast.error(
        'Fotoğraf okunamadı',
        err instanceof Error ? err.message : 'Lütfen geçerli bir görsel seçin.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveComposerPhoto = () => {
    setComposerImagePreview(null);
    setComposerPreparedImage(null);
    setComposerUploadedImageUrl(null);
    setVisionSummary(null);
  };

  const handlePrefillFromTrade = (tradeId: string) => {
    const t = trades.find((item) => item.id === tradeId);
    if (!t) return;
    setSymbol(t.symbol.toUpperCase());
    setMarket(t.market);
    setDirection(t.direction);
    setEntryPrice(String(t.entryPrice || ''));
    setStopLoss(t.stopLoss ? String(t.stopLoss) : '');
    setTakeProfit(t.takeProfit ? String(t.takeProfit) : '');
    setExitPrice(t.exitPrice ? String(t.exitPrice) : '');
    if (t.status === 'closed') {
      const rrPart = t.riskReward ? `${formatRR(t.riskReward)}` : formatPercent(t.pnlPercent, { showSign: true });
      setResultText(hideUsdAmount ? rrPart : `${formatUSD(t.netPnl, { showSign: true })} (${rrPart})`);
    } else {
      setResultText('Açık İşlem');
    }
    setTitle(
      `${t.symbol.toUpperCase()} ${t.direction === 'long' ? 'Long' : 'Short'} ${t.strategy ? `· ${t.strategy}` : 'İşlemi'}`
    );
    const noteParts = [t.preBiasNote, t.preTradeNotes, t.postTradeNotes].filter(Boolean);
    if (noteParts.length > 0) setBody(noteParts.join('\n'));
  };

  const resetComposer = () => {
    setEntryPrice('');
    setStopLoss('');
    setTakeProfit('');
    setExitPrice('');
    setResultText('');
    setTitle('');
    setBody('');
    setChartUrl('');
    setQuickPasteOpen(false);
    setQuickPasteText('');
    setQuickMatched([]);
    setComposerImagePreview(null);
    setComposerPreparedImage(null);
    setComposerUploadedImageUrl(null);
    setVisionSummary(null);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode || !profile) {
      toast.info('Giriş yapmalısın', 'Toplulukta paylaşım yapmak için ücretsiz ChartLog hesabınla giriş yap.');
      return;
    }
    const cleanSym = cleanExchangeSymbol(symbol) || symbol.trim().toUpperCase();
    if (!cleanSym) {
      toast.error('Sembol gerekli', 'Örn. BTCUSDT, XAUUSD, EURUSD veya NAS100 yaz.');
      return;
    }
    if (!title.trim() && !body.trim()) {
      toast.error('İçerik gerekli', 'Başlık veya analiz notu eklemelisin.');
      return;
    }

    const parsedEn = entryPrice.trim() ? parseTradingNumber(entryPrice) : null;
    const parsedSl = stopLoss.trim() ? parseTradingNumber(stopLoss) : null;
    const parsedTp = takeProfit.trim() ? parseTradingNumber(takeProfit) : null;
    const parsedEx = exitPrice.trim() ? parseTradingNumber(exitPrice) : null;

    setSubmitting(true);
    try {
      let uploadedImgUrl = composerUploadedImageUrl || undefined;
      if (composerPreparedImage && !uploadedImgUrl) {
        const up = await uploadCommunityChartImage(composerPreparedImage);
        uploadedImgUrl = up.imageUrl;
        setComposerUploadedImageUrl(up.imageUrl);
      }

      const created = await createCommunityPost({
        type: postType,
        symbol: cleanSym,
        market,
        direction,
        timeframe,
        entryPrice: parsedEn && parsedEn > 0 ? parsedEn : null,
        stopLoss: parsedSl && parsedSl > 0 ? parsedSl : null,
        takeProfit: parsedTp && parsedTp > 0 ? parsedTp : null,
        exitPrice: parsedEx && parsedEx > 0 ? parsedEx : null,
        resultText: resultText.trim(),
        hideUsdAmount,
        setupStatus: postType === 'setup' ? 'waiting' : 'active',
        title: title.trim(),
        body: body.trim(),
        chartUrl: chartUrl.trim() || undefined,
        imageUrl: uploadedImgUrl,
      });

      setPosts((prev) => [created, ...prev]);
      resetComposer();
      setComposerOpen(false);
      toast.success('Toplulukta yayınlandı!', `${created.symbol} paylaşımın herkesle paylaşıldı.`);
      // Fetch live price for newly posted symbol if missing
      if (lookupLivePrice(priceMap, created.symbol) === null) {
        const liveData = await fetchLivePrices([created.symbol]).catch(() => null);
        if (liveData?.priceMap) {
          setPriceMap((prev) => ({ ...prev, ...liveData.priceMap }));
        }
      }
    } catch (err) {
      toast.error(
        'Paylaşım gönderilemedi',
        err instanceof Error ? err.message : 'Lütfen tekrar deneyin.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (isDemoMode || !profile) {
      toast.info('Beğenmek için giriş yap', 'Demo Modu salt okunurdur; gerçek hesabınla beğenebilirsin.');
      return;
    }
    setBusyActionId(`like-${postId}`);
    try {
      const updated = await toggleCommunityLike(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    } catch (err) {
      toast.error('İşlem başarısız', err instanceof Error ? err.message : 'Beğeni kaydedilemedi.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSendComment = async (postId: string) => {
    if (isDemoMode || !profile) {
      toast.info('Yorum için giriş yap', 'Yorum yazmak için ChartLog hesabınla giriş yapmalısın.');
      return;
    }
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;

    setBusyActionId(`comment-${postId}`);
    try {
      const updated = await addCommunityComment(postId, text);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      toast.error('Yorum gönderilemedi', err instanceof Error ? err.message : 'Tekrar deneyin.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleStatusChange = async (postId: string, nextStatus: SetupStatus) => {
    setBusyActionId(`status-${postId}`);
    try {
      const updated = await updateCommunitySetupStatus(postId, nextStatus);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      toast.success(`Durum güncellendi: ${SETUP_STATUS_META[nextStatus].label}`);
    } catch (err) {
      toast.error('Güncellenemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDelete = async (postId: string) => {
    setBusyActionId(`del-${postId}`);
    try {
      await deleteCommunityPost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      toast.info('Paylaşım silindi');
    } catch (err) {
      toast.error('Silinemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleTogglePin = async (postId: string) => {
    setBusyActionId(`pin-${postId}`);
    try {
      const updated = await toggleCommunityPin(postId);
      setPosts((prev) => {
        const next = prev.map((p) => (p.id === postId ? updated : p));
        return [...next].sort((a, b) => {
          if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
      });
      toast.success(updated.isPinned ? 'Paylaşım en üste sabitlendi' : 'Sabitleme kaldırıldı');
    } catch (err) {
      toast.error('İşlem başarısız', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSaveCommentEdit = async (postId: string, commentId: string) => {
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      toast.error('Yorum boş olamaz');
      return;
    }
    setBusyActionId(`edit-c-${commentId}`);
    try {
      const updated = await editCommunityComment(postId, commentId, trimmed);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      setEditingCommentKey(null);
      setEditingCommentText('');
      toast.success('Yorum düzenlendi');
    } catch (err) {
      toast.error('Düzenlenemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    setBusyActionId(`del-c-${commentId}`);
    try {
      const updated = await deleteCommunityComment(postId, commentId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      if (editingCommentKey === `${postId}:${commentId}`) {
        setEditingCommentKey(null);
        setEditingCommentText('');
      }
      toast.info('Yorum silindi');
    } catch (err) {
      toast.error('Yorum silinemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyActionId(null);
    }
  };

  const openEditPostModal = (post: CommunityPost) => {
    setEditingPost(post);
    setEditTitle(post.title);
    setEditBody(post.body || '');
    setEditEntry(post.entryPrice ? String(post.entryPrice) : '');
    setEditExit(post.exitPrice ? String(post.exitPrice) : '');
    setEditSl(post.stopLoss ? String(post.stopLoss) : '');
    setEditTp(post.takeProfit ? String(post.takeProfit) : '');
    setEditResult(post.resultText || '');
    setEditChartUrl(post.chartUrl || '');
    setEditImageUrl(post.imageUrl || null);
    setEditPreparedImage(null);
  };

  const handleEditPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const prepared = await prepareChartImage(file);
      setEditPreparedImage(prepared);
      setEditImageUrl(prepared.dataUrl);
      toast.success('Yeni grafik fotoğrafı seçildi');
    } catch (err) {
      toast.error('Fotoğraf okunamadı', err instanceof Error ? err.message : 'Geçersiz görsel.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSavePostEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    if (!editTitle.trim() && !editBody.trim()) {
      toast.error('Başlık veya açıklama boş olamaz');
      return;
    }
    const parsedEditEn = editEntry.trim() ? parseTradingNumber(editEntry) : null;
    const parsedEditEx = editExit.trim() ? parseTradingNumber(editExit) : null;
    const parsedEditSl = editSl.trim() ? parseTradingNumber(editSl) : null;
    const parsedEditTp = editTp.trim() ? parseTradingNumber(editTp) : null;

    setSavingEdit(true);
    try {
      let nextImgUrl = editImageUrl || '';
      if (editPreparedImage) {
        const up = await uploadCommunityChartImage(editPreparedImage);
        nextImgUrl = up.imageUrl;
      }

      const updated = await editCommunityPost(editingPost.id, {
        title: editTitle.trim(),
        body: editBody.trim(),
        entryPrice: parsedEditEn && parsedEditEn > 0 ? parsedEditEn : null,
        exitPrice: parsedEditEx && parsedEditEx > 0 ? parsedEditEx : null,
        stopLoss: parsedEditSl && parsedEditSl > 0 ? parsedEditSl : null,
        takeProfit: parsedEditTp && parsedEditTp > 0 ? parsedEditTp : null,
        resultText: editResult.trim(),
        chartUrl: editChartUrl.trim(),
        imageUrl: nextImgUrl,
      });
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setEditingPost(null);
      setEditPreparedImage(null);
      toast.success('Paylaşım düzenlendi');
    } catch (err) {
      toast.error('Düzenlenemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              ChartLog Topluluk
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
              <Users className="h-3 w-3" />
              {counts.all} Paylaşım
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Bias analizlerini, fiyat gelmeden bekleyen aktif kurulumlarını ve işlemlerini diğer trader&apos;larla paylaş.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            size="sm"
            variant="secondary"
            loading={refreshing}
            onClick={() => void loadFeed(true)}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Yenile</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (isDemoMode) {
                toast.info(
                  'Paylaşım için giriş yap',
                  'Demo Modu ile akışı inceleyebilirsin; paylaşım atmak için ücretsiz hesabınla giriş yap.'
                );
              }
              setComposerOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Paylaşım Yap</span>
          </Button>
        </div>
      </div>

      {/* Multi-Filter Bar (Type + Symbol + Market + Direction + Search) */}
      <Card className="p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Type Tabs + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: `Tümü (${counts.all})` },
                { id: 'bias', label: `🎯 Bias (${counts.bias})` },
                { id: 'setup', label: `⏳ Aktif Kurulum (${counts.setup})` },
                { id: 'trade', label: `📊 İşlem (${counts.trade})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={cn(
                  'rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer',
                  typeFilter === tab.id
                    ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                    : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Sembol, @kullanıcı veya analiz ara..."
              className="input-base !pl-8 !py-1.5 !text-xs w-full"
            />
          </div>
        </div>

        {/* Row 2: Quick Symbol Chips (BTCUSDT, XAUUSD, EURUSD, NAS100...) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] shrink-0 mr-0.5">
            <Filter className="h-3 w-3" />
            Sembol:
          </span>
          <button
            type="button"
            onClick={() => setSymbolFilter('all')}
            className={cn(
              'rounded-md px-2 py-1 text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer',
              symbolFilter === 'all'
                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
                : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
            )}
          >
            Tümü
          </button>
          {symbolChips.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => setSymbolFilter((prev) => (prev === sym ? 'all' : sym))}
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-num font-semibold border transition-colors whitespace-nowrap cursor-pointer',
                symbolFilter === sym
                  ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                  : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              )}
            >
              {sym}
            </button>
          ))}
        </div>

        {/* Row 3: Market & Direction Selectors + Clear */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value as 'all' | MarketType)}
              aria-label="Piyasa filtresi"
              className="input-base !py-1 !px-2.5 !text-[11px] w-auto"
            >
              <option value="all">Tüm Piyasalar</option>
              {(Object.keys(MARKET_LABELS) as MarketType[]).map((m) => (
                <option key={m} value={m}>
                  {MARKET_LABELS[m]}
                </option>
              ))}
            </select>

            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as 'all' | CommunityDirection)}
              aria-label="Yön filtresi"
              className="input-base !py-1 !px-2.5 !text-[11px] w-auto"
            >
              <option value="all">Tüm Yönler</option>
              <option value="long">Yükseliş / Long</option>
              <option value="short">Düşüş / Short</option>
              <option value="neutral">Nötr / Yatay</option>
            </select>
          </div>

          {hasActiveFilter && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-[var(--text-muted)] font-num">
                {filteredPosts.length} sonuç gösteriliyor
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              >
                <X className="h-3 w-3" />
                Temizle
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* Feed List */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : filteredPosts.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={
            hasActiveFilter
              ? 'Bu filtreye uyan paylaşım bulunamadı'
              : 'Toplulukta ilk paylaşımı sen yap!'
          }
          description={
            hasActiveFilter
              ? 'Farklı bir sembol veya paylaşım türü seçerek diğer analizleri görebilirsin.'
              : 'BTCUSDT, XAUUSD, EURUSD veya NAS100 için Bias analizini, fiyat gelmeden bekleyen aktif kurulumunu ya da işlemini paylaş.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilter && (
                <Button size="sm" variant="secondary" onClick={clearFilters}>
                  Filtreleri Temizle
                </Button>
              )}
              <Button size="sm" onClick={() => setComposerOpen(true)}>
                <Plus className="h-4 w-4" />
                İlk Paylaşımı Oluştur
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-3.5">
          {filteredPosts.map((post) => {
            const typeMeta = POST_TYPE_META[post.type];
            const statusMeta = SETUP_STATUS_META[post.setupStatus];
            const livePrice = lookupLivePrice(priceMap, post.symbol);
            const priceDecimals = post.market === 'forex' ? 5 : 2;
            const entryDistPct =
              livePrice && post.entryPrice && livePrice > 0
                ? Number((((post.entryPrice - livePrice) / livePrice) * 100).toFixed(2))
                : null;
            const commentsOpen = openCommentsId === post.id;

            return (
              <Card
                key={post.id}
                className={cn(
                  'p-4 sm:p-5 space-y-3',
                  post.isPinned && 'border-amber-500/40 bg-amber-500/[0.03]'
                )}
              >
                {post.isPinned && (
                  <div className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                    <Pin className="h-3 w-3" />
                    <span>Sabitlenmiş Paylaşım</span>
                  </div>
                )}

                {/* Post Top Row: Author + Badges */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      username={post.authorUsername}
                      avatarUrl={post.authorAvatarUrl}
                      isFounder={Boolean(post.authorIsAdmin)}
                      size="md"
                      className="h-9 w-9"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          @{post.authorUsername}
                        </span>
                        {post.authorIsAdmin && (
                          <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">
                            <Crown className="h-2.5 w-2.5" />
                            <span>Kurucu</span>
                          </span>
                        )}
                        <span className="text-[10px] text-[var(--text-muted)]">·</span>
                        <span className="text-[11px] text-[var(--text-muted)] font-num">
                          {formatCommunityRelativeTime(post.createdAt)}
                        </span>
                        {post.editedAt && (
                          <span
                            title={`Düzenlendi: ${new Date(post.editedAt).toLocaleString('tr-TR')}`}
                            className="text-[10px] italic text-[var(--text-muted)]"
                          >
                            (düzenlendi)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                            typeMeta.badgeClass
                          )}
                        >
                          {typeMeta.shortLabel}
                        </span>
                        <span className="rounded-md bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-num font-bold text-[var(--text-primary)]">
                          {post.symbol}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                            post.direction === 'long'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : post.direction === 'short'
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-sky-500/15 text-sky-400'
                          )}
                        >
                          {post.direction === 'long' ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : post.direction === 'short' ? (
                            <TrendingDown className="h-3 w-3" />
                          ) : (
                            <Minus className="h-3 w-3" />
                          )}
                          {post.type === 'bias'
                            ? post.direction === 'long'
                              ? 'Yükseliş Bias'
                              : post.direction === 'short'
                                ? 'Düşüş Bias'
                                : 'Nötr Bias'
                            : post.direction === 'long'
                              ? 'Long'
                              : post.direction === 'short'
                                ? 'Short'
                                : 'Nötr'}
                        </span>
                        <span className="rounded-md bg-[var(--bg-surface-alt)] px-1.5 py-0.5 text-[10px] font-num text-[var(--text-muted)]">
                          {post.timeframe}
                        </span>
                        {post.type === 'setup' && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                              statusMeta.badgeClass
                            )}
                          >
                            <Clock className="h-2.5 w-2.5" />
                            {statusMeta.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Author / Admin Controls (Pin + Status + Edit + Delete) */}
                  {(post.isOwner || post.canModerate) && (
                    <div className="flex items-center gap-1 shrink-0">
                      {post.canModerate && (
                        <button
                          type="button"
                          disabled={busyActionId === `pin-${post.id}`}
                          onClick={() => void handleTogglePin(post.id)}
                          title={post.isPinned ? 'Sabitlemeyi kaldır' : 'En üste sabitle'}
                          aria-label={post.isPinned ? 'Sabitlemeyi kaldır' : 'En üste sabitle'}
                          className={cn(
                            'p-1.5 rounded-lg transition-colors cursor-pointer',
                            post.isPinned
                              ? 'text-amber-400 bg-amber-500/15'
                              : 'text-[var(--text-muted)] hover:text-amber-400 hover:bg-amber-500/10'
                          )}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {post.type === 'setup' && (
                        <select
                          value={post.setupStatus}
                          disabled={busyActionId === `status-${post.id}`}
                          onChange={(e) =>
                            void handleStatusChange(post.id, e.target.value as SetupStatus)
                          }
                          aria-label="Kurulum durumu"
                          className="input-base !py-1 !px-2 !text-[10px] w-auto"
                        >
                          <option value="waiting">Fiyat Bekleniyor</option>
                          <option value="active">İşlemde (Aktif)</option>
                          <option value="tp_hit">TP Oldu</option>
                          <option value="sl_hit">SL Oldu</option>
                          <option value="cancelled">İptal Edildi</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditPostModal(post)}
                        title="Paylaşımı düzenle"
                        aria-label="Paylaşımı düzenle"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyActionId === `del-${post.id}`}
                        onClick={() =>
                          setDeleteConfirm({
                            kind: 'post',
                            postId: post.id,
                            label: `${post.symbol} · ${post.title}`,
                          })
                        }
                        title="Paylaşımı sil"
                        aria-label="Paylaşımı sil"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Title & Analysis Text */}
                <div className="space-y-1.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                    {post.title}
                  </h3>
                  {post.body && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                      {post.body}
                    </p>
                  )}
                </div>

                {/* Attached Chart Screenshot (Tap to Zoom) */}
                {post.imageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxImage({
                        url: post.imageUrl!,
                        title: `${post.symbol} · ${post.title}`,
                      })
                    }
                    className="group relative block w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/30 cursor-pointer text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.imageUrl}
                      alt={`${post.symbol} grafik ekran görüntüsü`}
                      loading="lazy"
                      className="w-full max-h-72 object-contain"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-950/80 border border-white/15 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-xs group-hover:bg-slate-900">
                      <Maximize2 className="h-3 w-3" />
                      <span>Büyüt</span>
                    </span>
                  </button>
                )}

                {/* Price Levels Grid (For Pending Setups & Trades) */}
                {(post.entryPrice || post.exitPrice || post.stopLoss || post.takeProfit || post.resultText) && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/70 p-3 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      {post.entryPrice && (
                        <div>
                          <span className="text-[10px] text-[var(--text-muted)] block">
                            {post.type === 'setup' ? 'Hedef Giriş' : 'Giriş'}
                          </span>
                          <span className="font-num font-bold text-[var(--text-primary)]">
                            {formatExactPrice(post.entryPrice, priceDecimals)}
                          </span>
                        </div>
                      )}
                      {post.exitPrice && (
                        <div>
                          <span className="text-[10px] text-sky-400 block">Çıkış</span>
                          <span className="font-num font-bold text-sky-400">
                            {formatExactPrice(post.exitPrice, priceDecimals)}
                          </span>
                        </div>
                      )}
                      {post.stopLoss && (
                        <div>
                          <span className="text-[10px] text-rose-400 block">Stop Loss</span>
                          <span className="font-num font-bold text-rose-400">
                            {formatExactPrice(post.stopLoss, priceDecimals)}
                          </span>
                        </div>
                      )}
                      {post.takeProfit && (
                        <div>
                          <span className="text-[10px] text-emerald-500 block">Take Profit</span>
                          <span className="font-num font-bold text-emerald-500">
                            {formatExactPrice(post.takeProfit, priceDecimals)}
                          </span>
                        </div>
                      )}
                      {post.plannedRR ? (
                        <div>
                          <span className="text-[10px] text-[var(--text-muted)] block">
                            Planlanan R:R
                          </span>
                          <span className="font-num font-bold text-emerald-500">
                            1:{post.plannedRR}R
                          </span>
                        </div>
                      ) : post.resultText ? (
                        <div>
                          <span className="text-[10px] text-[var(--text-muted)] block">Sonuç</span>
                          <span className="font-num font-bold text-emerald-500">
                            {post.resultText}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {/* Live Price & Distance to Entry for Pending Setups */}
                    {livePrice !== null && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px]">
                        <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Canlı Fiyat:{' '}
                          <strong className="font-num text-[var(--text-primary)]">
                            {formatLivePrice(livePrice, priceDecimals)}
                          </strong>
                        </span>
                        {entryDistPct !== null && post.type === 'setup' && post.setupStatus === 'waiting' && (
                          <span className="font-num font-semibold text-amber-500">
                            Girişe {entryDistPct > 0 ? '+' : ''}
                            {entryDistPct.toFixed(2)}% uzak
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyActionId === `like-${post.id}`}
                      onClick={() => void handleToggleLike(post.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                        post.likedByMe
                          ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                          : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      <Heart className={cn('h-3.5 w-3.5', post.likedByMe && 'fill-rose-400')} />
                      <span className="font-num">{post.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenCommentsId(commentsOpen ? null : post.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="font-num">{post.comments.length} Yorum</span>
                    </button>
                  </div>

                  {post.chartUrl && (
                    <a
                      href={post.chartUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 hover:underline"
                    >
                      <span>Grafiği Aç</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {/* Expandable Comments */}
                {commentsOpen && (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5">
                    {post.comments.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Henüz yorum yok. İlk yorumu sen yaz.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {post.comments.map((c) => {
                          const cKey = `${post.id}:${c.id}`;
                          const isEditingThis = editingCommentKey === cKey;
                          const canEditComment = Boolean(c.isOwner || c.canModerate);
                          const canDeleteComment = Boolean(c.isOwner || post.isOwner || c.canModerate);
                          return (
                            <div
                              key={c.id}
                              className="rounded-xl bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                  <UserAvatar
                                    username={c.authorUsername}
                                    avatarUrl={c.authorAvatarUrl}
                                    isFounder={Boolean(c.authorIsAdmin)}
                                    size="xs"
                                  />
                                  <span className="font-bold text-[var(--text-primary)] truncate">
                                    @{c.authorUsername}
                                  </span>
                                  {c.authorIsAdmin && (
                                    <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/35 bg-amber-500/15 px-1 py-0.5 text-[8px] font-bold text-amber-400">
                                      <Crown className="h-2.5 w-2.5" />
                                      <span>Kurucu</span>
                                    </span>
                                  )}
                                  <span className="font-num text-[var(--text-muted)]">
                                    {formatCommunityRelativeTime(c.createdAt)}
                                  </span>
                                  {c.editedAt && (
                                    <span
                                      title={`Düzenlendi: ${new Date(c.editedAt).toLocaleString('tr-TR')}`}
                                      className="italic text-[var(--text-muted)]"
                                    >
                                      (düzenlendi)
                                    </span>
                                  )}
                                </div>

                                {(canEditComment || canDeleteComment) && !isEditingThis && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    {canEditComment && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingCommentKey(cKey);
                                          setEditingCommentText(c.text);
                                        }}
                                        title="Yorumu düzenle"
                                        aria-label="Yorumu düzenle"
                                        className="p-1 rounded-md text-[var(--text-muted)] hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    )}
                                    {canDeleteComment && (
                                      <button
                                        type="button"
                                        disabled={busyActionId === `del-c-${c.id}`}
                                        onClick={() =>
                                          setDeleteConfirm({
                                            kind: 'comment',
                                            postId: post.id,
                                            commentId: c.id,
                                            label: c.text.length > 90 ? `${c.text.slice(0, 90)}…` : c.text,
                                          })
                                        }
                                        title="Yorumu sil"
                                        aria-label="Yorumu sil"
                                        className="p-1 rounded-md text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {isEditingThis ? (
                                <div className="flex items-center gap-1.5 mt-1.5">
                                  <input
                                    type="text"
                                    value={editingCommentText}
                                    onChange={(e) => setEditingCommentText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleSaveCommentEdit(post.id, c.id);
                                      } else if (e.key === 'Escape') {
                                        setEditingCommentKey(null);
                                        setEditingCommentText('');
                                      }
                                    }}
                                    maxLength={400}
                                    autoFocus
                                    className="input-base !py-1 !px-2.5 !text-xs flex-1"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyActionId === `edit-c-${c.id}`}
                                    onClick={() => void handleSaveCommentEdit(post.id, c.id)}
                                    title="Kaydet"
                                    aria-label="Kaydet"
                                    className="h-7 w-7 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 hover:bg-emerald-400 cursor-pointer"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentKey(null);
                                      setEditingCommentText('');
                                    }}
                                    title="İptal"
                                    aria-label="İptal"
                                    className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug break-words">
                                  {c.text}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentDrafts[post.id] || ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSendComment(post.id);
                          }
                        }}
                        placeholder="Yorum yaz..."
                        maxLength={400}
                        className="input-base !py-1.5 !px-3 !text-xs flex-1"
                      />
                      <Button
                        size="sm"
                        loading={busyActionId === `comment-${post.id}`}
                        onClick={() => void handleSendComment(post.id)}
                      >
                        <Send className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setComposerOpen(false);
          }}
        >
          <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  Toplulukta Yeni Paylaşım
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isDemoMode && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-300">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>Paylaşım yayınlamak için ChartLog hesabınla giriş yapmalısın.</span>
                </div>
                <Link href="/giris" className="font-bold text-amber-200 underline shrink-0">
                  Giriş Yap
                </Link>
              </div>
            )}

            <form onSubmit={handleCreatePost} className="space-y-3.5">
              {/* Post Type Picker */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'bias', label: '🎯 Bias', sub: 'Yön analizi' },
                    { id: 'setup', label: '⏳ Aktif Kurulum', sub: 'Fiyat bekleniyor' },
                    { id: 'trade', label: '📊 İşlem', sub: 'Açık / kapalı' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPostType(opt.id)}
                    className={cn(
                      'rounded-xl border p-2.5 text-left transition-colors cursor-pointer',
                      postType === opt.id
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    )}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{opt.sub}</p>
                  </button>
                ))}
              </div>

              {/* Prominent Chart Photo Upload + AI Vision Auto-Read */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-6 w-6 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                      <Camera className="h-3.5 w-3.5 text-sky-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1">
                        <span>Grafik Fotoğrafı Ekle &amp; Otomatik Oku</span>
                        <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 border border-sky-500/30 px-1 py-0.5 text-[9px] font-bold text-sky-400">
                          <Sparkles className="h-2.5 w-2.5" />
                          AI
                        </span>
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        TradingView / MT5 ekran görüntüsü ekle — giriş, çıkış, SL ve TP otomatik okunsun
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)] cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={autoReadPhoto}
                      onChange={(e) => setAutoReadPhoto(e.target.checked)}
                      className="rounded accent-sky-500"
                    />
                    <span>Otomatik oku</span>
                  </label>
                </div>

                {composerImagePreview ? (
                  <div className="space-y-2">
                    <div className="relative rounded-xl border border-[var(--border-subtle)] bg-black/30 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={composerImagePreview}
                        alt="Paylaşım grafiği önizleme"
                        className="w-full max-h-48 object-contain"
                      />
                      {analyzingPhoto && (
                        <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-1.5 p-3 text-center">
                          <Loader2 className="h-5 w-5 text-sky-400 animate-spin" />
                          <p className="text-xs font-bold text-white">
                            Grafikten sayılar okunuyor...
                          </p>
                          <p className="text-[10px] text-slate-300">
                            Sembol, yön, giriş, çıkış, SL ve TP tespit ediliyor
                          </p>
                        </div>
                      )}
                    </div>

                    {visionSummary && (
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-[10px] font-semibold text-emerald-400 inline-flex items-center gap-1">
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
                          <p className="text-[10px] text-[var(--text-secondary)] leading-snug">
                            {visionSummary.notes}
                          </p>
                        )}
                        {visionSummary.chips.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {visionSummary.chips.map((c) => (
                              <span
                                key={c}
                                className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-num font-semibold text-emerald-300"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        )}
                        {visionSummary.warnings.length > 0 && (
                          <div className="space-y-0.5 pt-0.5">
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
                      <span className="text-[10px] text-[var(--text-muted)] inline-flex items-center gap-1">
                        <ImageIcon className="h-3 w-3 text-emerald-500" />
                        Fotoğraf paylaşıma eklenecek
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {composerPreparedImage && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="xs"
                            disabled={analyzingPhoto}
                            onClick={() => void runCommunityVisionScan(composerPreparedImage)}
                          >
                            <RefreshCw className={cn('h-3 w-3', analyzingPhoto && 'animate-spin')} />
                            <span>Tekrar Oku</span>
                          </Button>
                        )}
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer">
                          <Upload className="h-3 w-3" />
                          <span>Değiştir</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleComposerPhotoSelect}
                            disabled={analyzingPhoto}
                            className="hidden"
                          />
                        </label>
                        <Button
                          type="button"
                          variant="danger"
                          size="xs"
                          onClick={handleRemoveComposerPhoto}
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Sil</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col sm:flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-sky-500/40 bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-hover)]/70 py-3.5 px-3 cursor-pointer transition-colors">
                    <div className="flex items-center gap-1.5 text-sky-400 font-semibold text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Grafik Fotoğrafı Seç (Galeri / Ekran Görüntüsü)</span>
                    </div>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      HEIC, PNG, JPG, WEBP
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleComposerPhotoSelect}
                      disabled={analyzingPhoto}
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
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-emerald-500/[0.06] transition-colors cursor-pointer"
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
                        Giriş, çıkış, SL, TP ve sembolü kopyala-yapıştır ile hatasız doldur
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 text-[11px] font-semibold text-emerald-500">
                    <span className="hidden sm:inline">{quickPasteOpen ? 'Gizle' : 'Aç'}</span>
                    {quickPasteOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </div>
                </button>

                {quickPasteOpen && (
                  <div className="px-3 pb-3 pt-1.5 space-y-2 border-t border-emerald-500/15">
                    <textarea
                      rows={3}
                      value={quickPasteText}
                      onChange={(e) => setQuickPasteText(e.target.value)}
                      placeholder={`Örn. TV: BINANCE:BTCUSDT 4H Long Giriş: 50.250,50 SL: 49.800,00 TP: 52.100,25\nÖrn. MT5: XAUUSD, sell 0.50\n3 594.33 → 3 582.10 S/L: 3 596.33 T/P: 3 541.81`}
                      className="input-base !text-xs font-num w-full resize-y"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="xs"
                          onClick={() => applyCommunityQuickImport(quickPasteText)}
                          disabled={!quickPasteText.trim()}
                        >
                          <Zap className="h-3 w-3" />
                          <span>Verileri Doldur</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => void handleCommunityClipboardPaste()}
                        >
                          <ClipboardPaste className="h-3 w-3" />
                          <span>Panodan Yapıştır</span>
                        </Button>
                      </div>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        Tüm ondalıklar eksiksiz korunur
                      </span>
                    </div>

                    {quickMatched.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {quickMatched.map((item) => (
                          <span
                            key={item}
                            className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-num font-semibold text-emerald-400"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Quick Prefill from Own Trades */}
              {postType !== 'bias' && trades.length > 0 && (
                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                    İşlemlerimden Otomatik Doldur (Opsiyonel)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handlePrefillFromTrade(e.target.value);
                    }}
                    className="input-base !py-1.5 !text-xs w-full"
                  >
                    <option value="">— Mevcut bir işlemini seç —</option>
                    {trades.slice(0, 15).map((t: Trade) => (
                      <option key={t.id} value={t.id}>
                        {t.symbol} · {t.direction.toUpperCase()} ·{' '}
                        {t.status === 'open' ? 'AÇIK' : formatUSD(t.netPnl, { showSign: true })}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Symbol + Market + Timeframe */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {['BTCUSDT', 'XAUUSD', 'EURUSD', 'NAS100', 'ETHUSDT', 'USOIL'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSymbol(s);
                        setMarket(guessMarketTypeFromSymbol(s));
                      }}
                      className={cn(
                        'rounded-md border px-2 py-0.5 text-[10px] font-num font-semibold cursor-pointer',
                        symbol === s
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                          : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                      Sembol *
                    </label>
                    <input
                      type="text"
                      required
                      value={symbol}
                      onChange={(e) => {
                        const v = e.target.value.toUpperCase();
                        setSymbol(v);
                        if (v.length >= 3) setMarket(guessMarketTypeFromSymbol(v));
                      }}
                      onBlur={() => {
                        if (symbol.includes(':') || symbol.includes('.')) {
                          const cleaned = cleanExchangeSymbol(symbol);
                          if (cleaned) {
                            setSymbol(cleaned);
                            setMarket(guessMarketTypeFromSymbol(cleaned));
                          }
                        }
                      }}
                      placeholder="BTCUSDT"
                      className="input-base !py-1.5 !px-2.5 !text-xs font-num uppercase w-full"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                      Piyasa
                    </label>
                    <select
                      value={market}
                      onChange={(e) => setMarket(e.target.value as MarketType)}
                      className="input-base !py-1.5 !px-2 !text-xs w-full"
                    >
                      {(Object.keys(MARKET_LABELS) as MarketType[]).map((m) => (
                        <option key={m} value={m}>
                          {MARKET_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                      Zaman Dilimi
                    </label>
                    <select
                      value={timeframe}
                      onChange={(e) => setTimeframe(e.target.value as CommunityTimeframe)}
                      className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                    >
                      {TIMEFRAMES.map((tf) => (
                        <option key={tf} value={tf}>
                          {tf}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Direction / Bias */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'long', label: postType === 'bias' ? 'Yükseliş' : 'Long', cls: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500' },
                    { id: 'short', label: postType === 'bias' ? 'Düşüş' : 'Short', cls: 'bg-rose-500/15 border-rose-500/40 text-rose-400' },
                    { id: 'neutral', label: 'Nötr / Yatay', cls: 'bg-sky-500/15 border-sky-500/40 text-sky-400' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDirection(d.id)}
                    className={cn(
                      'rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer',
                      direction === d.id
                        ? d.cls
                        : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    )}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {/* Entry / Exit / SL / TP Levels (Setup & Trade) */}
              {postType !== 'bias' && (
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/50 p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-secondary)] flex items-center gap-1">
                      <Target className="h-3.5 w-3.5 text-emerald-500" />
                      {postType === 'setup'
                        ? 'Fiyat Beklenen Kurulum Seviyeleri'
                        : 'İşlem Fiyat Seviyeleri'}
                    </span>
                    {composerPlannedRR && (
                      <span className="font-num font-bold text-emerald-500">
                        Planlanan R:R 1:{composerPlannedRR}R
                      </span>
                    )}
                  </div>
                  <div
                    className={cn(
                      'grid gap-2',
                      postType === 'trade' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                    )}
                  >
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                        {postType === 'setup' ? 'Hedef Giriş' : 'Giriş'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={entryPrice}
                        onChange={(e) => setEntryPrice(e.target.value)}
                        placeholder="3594.33"
                        className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                      />
                    </div>
                    {postType === 'trade' && (
                      <div>
                        <label className="text-[10px] text-sky-400 block mb-1">Çıkış</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={exitPrice}
                          onChange={(e) => setExitPrice(e.target.value)}
                          placeholder="3582.10"
                          className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                        />
                      </div>
                    )}
                    <div>
                      <label className="text-[10px] text-rose-400 block mb-1">Stop Loss</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={stopLoss}
                        onChange={(e) => setStopLoss(e.target.value)}
                        placeholder="3530.00"
                        className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-emerald-500 block mb-1">Take Profit</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={takeProfit}
                        onChange={(e) => setTakeProfit(e.target.value)}
                        placeholder="3610.50"
                        className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                      />
                    </div>
                  </div>
                  {postType === 'trade' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                          Sonuç (örn. +2.4R veya +$380)
                        </label>
                        <input
                          type="text"
                          value={resultText}
                          onChange={(e) => setResultText(e.target.value)}
                          placeholder="+2.5R"
                          className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] pt-4 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hideUsdAmount}
                          onChange={(e) => setHideUsdAmount(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>USD Tutarını Gizle</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Title + Analysis + Optional Chart URL */}
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Başlık *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    postType === 'setup'
                      ? 'Örn: XAUUSD 3550 FVG temasından Long bekliyorum'
                      : postType === 'bias'
                        ? 'Örn: BTCUSDT 4H yükseliş yapısı korunuyor, hedef 53K'
                        : 'Örn: NAS100 Londra–NY açılış kırılımı +2.4R'
                  }
                  className="input-base !py-2 !text-xs w-full"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Analiz &amp; Gerekçe
                </label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Neden bu yönü veya giriş bölgesini bekliyorsun? Likidite, yapı kırılımı, haber beklentisi..."
                  className="input-base !text-xs w-full resize-y"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                  TradingView Grafik Linki (Opsiyonel)
                </label>
                <input
                  type="url"
                  value={chartUrl}
                  onChange={(e) => setChartUrl(e.target.value)}
                  placeholder="https://www.tradingview.com/x/..."
                  className="input-base !py-1.5 !text-xs w-full"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setComposerOpen(false)}>
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  loading={submitting || analyzingPhoto}
                  disabled={isDemoMode}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Toplulukta Yayınla</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Post Modal */}
      {editingPost && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditingPost(null);
          }}
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  Paylaşımı Düzenle ({editingPost.symbol})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePostEdit} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Başlık *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="input-base !py-2 !text-xs w-full"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Analiz &amp; Gerekçe
                </label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="input-base !text-xs w-full resize-y"
                />
              </div>

              {editingPost.type !== 'bias' && (
                <div
                  className={cn(
                    'grid gap-2',
                    editingPost.type === 'trade' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                  )}
                >
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                      {editingPost.type === 'setup' ? 'Hedef Giriş' : 'Giriş'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={editEntry}
                      onChange={(e) => setEditEntry(e.target.value)}
                      className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                    />
                  </div>
                  {editingPost.type === 'trade' && (
                    <div>
                      <label className="text-[10px] text-sky-400 block mb-1">Çıkış</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={editExit}
                        onChange={(e) => setEditExit(e.target.value)}
                        className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-[10px] text-rose-400 block mb-1">Stop Loss</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={editSl}
                      onChange={(e) => setEditSl(e.target.value)}
                      className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-emerald-500 block mb-1">Take Profit</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={editTp}
                      onChange={(e) => setEditTp(e.target.value)}
                      className="input-base !py-1.5 !px-2 !text-xs font-num w-full"
                    />
                  </div>
                </div>
              )}

              {editingPost.type === 'trade' && (
                <div>
                  <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                    Sonuç (örn. +2.4R veya +$380)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editResult}
                    onChange={(e) => setEditResult(e.target.value)}
                    className="input-base !py-1.5 !px-2.5 !text-xs font-num w-full"
                  />
                </div>
              )}

              {/* Edit Chart Screenshot */}
              <div>
                <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                  Grafik Fotoğrafı (Opsiyonel)
                </label>
                {editImageUrl ? (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-2 space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={editImageUrl}
                      alt="Grafik fotoğrafı"
                      className="w-full max-h-40 object-contain rounded-lg bg-black/30"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <label className="text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer">
                        Değiştir
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleEditPhotoSelect}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditImageUrl(null);
                          setEditPreparedImage(null);
                        }}
                        className="text-[11px] text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                      >
                        Kaldır
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-alt)]/60 hover:bg-[var(--bg-hover)]/60 py-2.5 px-3 text-xs font-medium text-sky-400 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Grafik Fotoğrafı Ekle</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleEditPhotoSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium text-[var(--text-muted)] block mb-1">
                  TradingView Grafik Linki (Opsiyonel)
                </label>
                <input
                  type="url"
                  value={editChartUrl}
                  onChange={(e) => setEditChartUrl(e.target.value)}
                  placeholder="https://www.tradingview.com/x/..."
                  className="input-base !py-1.5 !text-xs w-full"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditingPost(null)}>
                  Vazgeç
                </Button>
                <Button type="submit" size="sm" loading={savingEdit}>
                  <Check className="h-3.5 w-3.5" />
                  <span>Değişiklikleri Kaydet</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Chart Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xs flex flex-col items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxImage(null)}
        >
          <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3">
            <p className="text-xs sm:text-sm font-bold text-white truncate">
              {lightboxImage.title}
            </p>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImage.url}
            alt={lightboxImage.title}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] object-contain rounded-xl border border-white/15 shadow-2xl"
          />
        </div>
      )}

      {/* Delete Confirmation Modal (Posts & Comments) */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busyActionId) setDeleteConfirm(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <Trash2 className="h-5 w-5 text-rose-400" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {deleteConfirm.kind === 'post'
                    ? 'Bu paylaşımı silmek istediğine emin misin?'
                    : 'Bu yorumu silmek istediğine emin misin?'}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 break-words">
                  {deleteConfirm.label}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                  Bu işlem geri alınamaz.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(busyActionId)}
                onClick={() => setDeleteConfirm(null)}
              >
                Vazgeç
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={
                  deleteConfirm.kind === 'post'
                    ? busyActionId === `del-${deleteConfirm.postId}`
                    : busyActionId === `del-c-${deleteConfirm.commentId}`
                }
                onClick={async () => {
                  if (deleteConfirm.kind === 'post') {
                    await handleDelete(deleteConfirm.postId);
                  } else {
                    await handleDeleteComment(deleteConfirm.postId, deleteConfirm.commentId);
                  }
                  setDeleteConfirm(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Evet, Sil</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
