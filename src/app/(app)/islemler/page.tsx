'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Plus,
  FileSpreadsheet,
  Search,
  Filter,
  ArrowUpDown,
  Pencil,
  Trash2,
  Eye,
  Image as ImageIcon,
  X,
  ListOrdered,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import {
  cn,
  formatDateTR,
  formatPercent,
  formatPrice,
  formatRR,
  formatUSD,
} from '@/lib/format';
import { Badge, Button, Card, EmptyState, Modal, Skeleton } from '@/components/ui/Primitives';
import { TradeFormModal } from '@/components/trades/TradeFormModal';
import { CsvImportModal } from '@/components/trades/CsvImportModal';
import {
  BIAS_LABELS,
  BIAS_SHORT_LABELS,
  MARKET_LABELS,
  type MarketType,
  type Trade,
  type TradeBias,
  type TradeFilterState,
} from '@/types';

function getBiasBadgeVariant(bias: TradeBias): 'profit' | 'loss' | 'warning' {
  if (bias === 'bullish') return 'profit';
  if (bias === 'bearish') return 'loss';
  return 'warning';
}

const INITIAL_FILTERS: TradeFilterState = {
  search: '',
  accountId: 'all',
  market: 'all',
  direction: 'all',
  status: 'all',
  outcome: 'all',
  strategy: 'all',
  emotion: 'all',
  dateFrom: '',
  dateTo: '',
  sortBy: 'entryDate',
  sortDir: 'desc',
};

function TradesJournalContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { accounts, filteredTradesByAccount, tags, playbooks, loading, removeTrade } = useData();
  const toast = useToast();

  const [filters, setFilters] = useState<TradeFilterState>(INITIAL_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [inspectTrade, setInspectTrade] = useState<Trade | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const isNew = searchParams.get('yeni') === '1';
    const isImport = searchParams.get('iceaktar') === '1';
    if (!isNew && !isImport) return;

    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (isNew) {
        setEditingTrade(null);
        setFormOpen(true);
      } else if (isImport) {
        setImportOpen(true);
      }
      router.replace('/islemler', { scroll: false });
    });

    return () => {
      active = false;
    };
  }, [searchParams, router]);

  const strategyTags = useMemo(() => tags.filter((t) => t.category === 'strategy'), [tags]);
  const emotionTags = useMemo(() => tags.filter((t) => t.category === 'emotion'), [tags]);

  const accountMap = useMemo(() => {
    const m = new Map<string, string>();
    accounts.forEach((a) => m.set(a.id, a.name));
    return m;
  }, [accounts]);

  const filtered = useMemo(() => {
    const list = filteredTradesByAccount.filter((t) => {
      if (filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        const hit =
          t.symbol.toLowerCase().includes(q) ||
          (t.strategy || '').toLowerCase().includes(q) ||
          (t.preTradeNotes || '').toLowerCase().includes(q) ||
          (t.postTradeNotes || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (filters.market !== 'all' && t.market !== filters.market) return false;
      if (filters.direction !== 'all' && t.direction !== filters.direction) return false;
      if (filters.status !== 'all' && t.status !== filters.status) return false;
      if (filters.outcome !== 'all') {
        if (t.status !== 'closed') return false;
        if (filters.outcome === 'win' && t.netPnl <= 0.005) return false;
        if (filters.outcome === 'loss' && t.netPnl >= -0.005) return false;
        if (filters.outcome === 'breakeven' && Math.abs(t.netPnl) > 0.005) return false;
      }
      if (filters.strategy !== 'all' && t.strategy !== filters.strategy) return false;
      if (filters.emotion !== 'all' && !(t.emotions || []).includes(filters.emotion)) return false;
      if (filters.dateFrom) {
        if (new Date(t.entryDate) < new Date(filters.dateFrom)) return false;
      }
      if (filters.dateTo) {
        const end = new Date(filters.dateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(t.entryDate) > end) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (filters.sortBy === 'entryDate') {
        cmp = new Date(a.entryDate).getTime() - new Date(b.entryDate).getTime();
      } else if (filters.sortBy === 'netPnl') {
        cmp = (a.netPnl || 0) - (b.netPnl || 0);
      } else if (filters.sortBy === 'pnlPercent') {
        cmp = (a.pnlPercent || 0) - (b.pnlPercent || 0);
      } else if (filters.sortBy === 'symbol') {
        cmp = a.symbol.localeCompare(b.symbol);
      } else if (filters.sortBy === 'riskReward') {
        cmp = (a.riskReward ?? -999) - (b.riskReward ?? -999);
      }
      return filters.sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [filteredTradesByAccount, filters]);

  const filteredSummary = useMemo(() => {
    const closed = filtered.filter((t) => t.status === 'closed');
    const net = closed.reduce((acc, t) => acc + t.netPnl, 0);
    const wins = closed.filter((t) => t.netPnl > 0.005).length;
    const winRate = closed.length > 0 ? (wins / closed.length) * 100 : 0;
    return { net, count: filtered.length, winRate };
  }, [filtered]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.market !== 'all') n++;
    if (filters.direction !== 'all') n++;
    if (filters.status !== 'all') n++;
    if (filters.outcome !== 'all') n++;
    if (filters.strategy !== 'all') n++;
    if (filters.emotion !== 'all') n++;
    if (filters.dateFrom) n++;
    if (filters.dateTo) n++;
    return n;
  }, [filters]);

  const handleSort = (col: TradeFilterState['sortBy']) => {
    setFilters((prev) => ({
      ...prev,
      sortBy: col,
      sortDir: prev.sortBy === col && prev.sortDir === 'desc' ? 'asc' : 'desc',
    }));
  };

  const handleDelete = async (trade: Trade) => {
    setDeletingId(trade.id);
    try {
      await removeTrade(trade);
      toast.success('İşlem silindi', `${trade.symbol} kaydı günlüğünüzden kaldırıldı.`);
      if (inspectTrade?.id === trade.id) setInspectTrade(null);
    } catch {
      toast.error('Silme hatası', 'İşlem silinirken bir hata oluştu.');
    } finally {
      setDeletingId(null);
    }
  };

  const inspectedPlaybook = useMemo(
    () => (inspectTrade?.playbookId ? playbooks.find((p) => p.id === inspectTrade.playbookId) : null),
    [inspectTrade, playbooks]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">İşlem Günlüğü</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Tüm global piyasa işlemlerinizi USD bazında kaydedin, filtreleyin ve analiz edin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            CSV / Excel İçe Aktar
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingTrade(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni İşlem Ekle
          </Button>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              placeholder="Sembol, strateji veya notlarda ara (örn. BTCUSDT, Breakout)..."
              className="input-base pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={showFilters || activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
            >
              <Filter className="h-3.5 w-3.5" />
              Filtreler
              {activeFilterCount > 0 && (
                <span className="ml-1 rounded-full bg-emerald-500 text-slate-950 px-1.5 py-0.2 text-[10px] font-bold">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            {activeFilterCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilters(INITIAL_FILTERS)}
              >
                <X className="h-3.5 w-3.5" />
                Temizle
              </Button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <select
              value={filters.market}
              onChange={(e) => setFilters((p) => ({ ...p, market: e.target.value as 'all' | MarketType }))}
              className="input-base !text-xs"
            >
              <option value="all">Tüm Piyasalar</option>
              {Object.entries(MARKET_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <select
              value={filters.direction}
              onChange={(e) => setFilters((p) => ({ ...p, direction: e.target.value as TradeFilterState['direction'] }))}
              className="input-base !text-xs"
            >
              <option value="all">Tüm Yönler</option>
              <option value="long">Long</option>
              <option value="short">Short</option>
            </select>

            <select
              value={filters.outcome}
              onChange={(e) => setFilters((p) => ({ ...p, outcome: e.target.value as TradeFilterState['outcome'] }))}
              className="input-base !text-xs"
            >
              <option value="all">Kâr / Zarar (Tümü)</option>
              <option value="win">Kârlı İşlemler</option>
              <option value="loss">Zararlı İşlemler</option>
              <option value="breakeven">Başabaş</option>
            </select>

            <select
              value={filters.status}
              onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value as TradeFilterState['status'] }))}
              className="input-base !text-xs"
            >
              <option value="all">Tüm Durumlar</option>
              <option value="closed">Kapalı</option>
              <option value="open">Açık</option>
            </select>

            <select
              value={filters.strategy}
              onChange={(e) => setFilters((p) => ({ ...p, strategy: e.target.value }))}
              className="input-base !text-xs"
            >
              <option value="all">Tüm Stratejiler</option>
              {strategyTags.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={filters.emotion}
              onChange={(e) => setFilters((p) => ({ ...p, emotion: e.target.value }))}
              className="input-base !text-xs"
            >
              <option value="all">Tüm Duygu Etiketleri</option>
              {emotionTags.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
              className="input-base !text-xs font-num"
              title="Başlangıç tarihi"
            />

            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
              className="input-base !text-xs font-num"
              title="Bitiş tarihi"
            />
          </div>
        )}

        {/* Filtered Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          <span>
            Gösterilen: <strong className="text-[var(--text-primary)] font-num">{filteredSummary.count}</strong> işlem
          </span>
          <div className="flex items-center gap-4 font-num">
            <span>
              Kazanma Oranı:{' '}
              <strong className="text-[var(--text-primary)]">%{filteredSummary.winRate.toFixed(1)}</strong>
            </span>
            <span>
              Filtrelenen Net P&amp;L:{' '}
              <strong
                className={
                  filteredSummary.net > 0
                    ? 'text-emerald-500'
                    : filteredSummary.net < 0
                      ? 'text-rose-400'
                      : 'text-[var(--text-primary)]'
                }
              >
                {formatUSD(filteredSummary.net, { showSign: true })}
              </strong>
            </span>
          </div>
        </div>
      </Card>

      {/* Trades Table */}
      {loading ? (
        <Card padding="sm" className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ListOrdered className="h-5 w-5" />}
          title="Eşleşen işlem kaydı bulunamadı"
          description="Filtreleri sıfırlayın veya yeni bir işlem ekleyerek işlem günlüğünüzü oluşturmaya başlayın."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingTrade(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Yeni İşlem Ekle
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile Trade Cards (< md) */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((trade) => (
              <Card key={`m-${trade.id}`} padding="sm" className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-num text-sm font-bold text-[var(--text-primary)]">
                        {trade.symbol}
                      </span>
                      <Badge variant={trade.direction === 'long' ? 'profit' : 'loss'}>
                        {trade.direction === 'long' ? 'LONG' : 'SHORT'}
                      </Badge>
                      {trade.status === 'open' && <Badge variant="warning">Açık</Badge>}
                      {trade.screenshotUrl && (
                        <ImageIcon className="h-3.5 w-3.5 text-sky-400" aria-label="Görsel var" />
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                      {MARKET_LABELS[trade.market]} · {formatDateTR(trade.entryDate)} ·{' '}
                      {accountMap.get(trade.accountId) || 'Portföy'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {trade.status === 'open' ? (
                      <span className="text-xs text-amber-400 font-semibold">Açık</span>
                    ) : (
                      <>
                        <div
                          className={cn(
                            'font-num text-sm font-bold',
                            trade.netPnl > 0
                              ? 'text-emerald-500'
                              : trade.netPnl < 0
                                ? 'text-rose-400'
                                : 'text-[var(--text-primary)]'
                          )}
                        >
                          {formatUSD(trade.netPnl, { showSign: true })}
                        </div>
                        <div className="font-num text-[10px] text-[var(--text-muted)]">
                          {formatPercent(trade.pnlPercent, { showSign: true })} ·{' '}
                          {formatRR(trade.riskReward)}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-num bg-[var(--bg-surface-alt)] rounded-lg px-2.5 py-1.5 border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)]">
                    {formatPrice(trade.entryPrice)} →{' '}
                    {trade.status === 'open' ? '—' : formatPrice(trade.exitPrice)}
                  </span>
                  <span className="text-[var(--text-muted)]">Miktar: {trade.quantity}</span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1 min-w-0">
                    {trade.strategy && <Badge variant="neutral">{trade.strategy}</Badge>}
                    {(trade.preBias || trade.postBias) && (
                      <Badge
                        variant={
                          trade.preBias && trade.postBias
                            ? trade.preBias === trade.postBias
                              ? 'profit'
                              : 'warning'
                            : getBiasBadgeVariant((trade.preBias || trade.postBias)!)
                        }
                      >
                        Bias: {trade.preBias ? BIAS_SHORT_LABELS[trade.preBias] : '—'} →{' '}
                        {trade.postBias ? BIAS_SHORT_LABELS[trade.postBias] : '—'}
                      </Badge>
                    )}
                    {trade.ruleComplianceScore !== null && (
                      <Badge
                        variant={
                          trade.ruleComplianceScore >= 80
                            ? 'profit'
                            : trade.ruleComplianceScore >= 50
                              ? 'warning'
                              : 'loss'
                        }
                      >
                        %{trade.ruleComplianceScore}
                      </Badge>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspectTrade(trade)}
                      className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] cursor-pointer"
                      aria-label="Detayları incele"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTrade(trade);
                        setFormOpen(true);
                      }}
                      className="p-2 rounded-lg text-[var(--text-muted)] hover:text-sky-400 bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] cursor-pointer"
                      aria-label="Düzenle"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === trade.id}
                      onClick={() => handleDelete(trade)}
                      className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-400 bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] cursor-pointer"
                      aria-label="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop Table (md+) */}
          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('entryDate')}
                      className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Tarih <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('symbol')}
                      className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Sembol <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-medium">Yön</th>
                  <th className="py-3 px-3 font-medium">Giriş / Çıkış</th>
                  <th className="py-3 px-3 font-medium">Strateji &amp; Psikoloji</th>
                  <th className="py-3 px-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('riskReward')}
                      className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      R:R <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('netPnl')}
                      className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Net P&amp;L <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-medium text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filtered.map((trade) => (
                  <tr
                    key={trade.id}
                    className="hover:bg-[var(--bg-hover)]/50 transition-colors group"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-num text-[var(--text-primary)]">
                        {formatDateTR(trade.entryDate)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {accountMap.get(trade.accountId) || 'Portföy'}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-num font-bold text-[var(--text-primary)]">
                          {trade.symbol}
                        </span>
                        {trade.screenshotUrl && (
                          <ImageIcon
                            className="h-3.5 w-3.5 text-sky-400"
                            aria-label="Ekran görüntüsü mevcut"
                          />
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {MARKET_LABELS[trade.market]}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={trade.direction === 'long' ? 'profit' : 'loss'}>
                          {trade.direction === 'long' ? 'LONG' : 'SHORT'}
                        </Badge>
                        {trade.status === 'open' && <Badge variant="warning">Açık</Badge>}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-num">
                      <div className="text-[var(--text-primary)]">
                        {formatPrice(trade.entryPrice)}{' '}
                        <span className="text-[var(--text-muted)]">→</span>{' '}
                        {trade.status === 'open' ? '—' : formatPrice(trade.exitPrice)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        Miktar: {trade.quantity} · Kom: {formatUSD(trade.commission)}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[250px]">
                      <div className="flex flex-wrap gap-1">
                        {trade.strategy && <Badge variant="neutral">{trade.strategy}</Badge>}
                        {(trade.preBias || trade.postBias) && (
                          <Badge
                            variant={
                              trade.preBias && trade.postBias
                                ? trade.preBias === trade.postBias
                                  ? 'profit'
                                  : 'warning'
                                : getBiasBadgeVariant((trade.preBias || trade.postBias)!)
                            }
                          >
                            Bias: {trade.preBias ? BIAS_SHORT_LABELS[trade.preBias] : '—'} →{' '}
                            {trade.postBias ? BIAS_SHORT_LABELS[trade.postBias] : '—'}
                          </Badge>
                        )}
                        {(trade.emotions || []).slice(0, 2).map((em) => (
                          <Badge key={em} variant="info">
                            {em}
                          </Badge>
                        ))}
                        {trade.ruleComplianceScore !== null && (
                          <Badge
                            variant={
                              trade.ruleComplianceScore >= 80
                                ? 'profit'
                                : trade.ruleComplianceScore >= 50
                                  ? 'warning'
                                  : 'loss'
                            }
                          >
                            %{trade.ruleComplianceScore}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-num whitespace-nowrap">
                      <span
                        className={cn(
                          'font-semibold',
                          (trade.riskReward ?? 0) > 0
                            ? 'text-emerald-500'
                            : (trade.riskReward ?? 0) < 0
                              ? 'text-rose-400'
                              : 'text-[var(--text-muted)]'
                        )}
                      >
                        {formatRR(trade.riskReward)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {trade.status === 'open' ? (
                        <span className="text-[var(--text-muted)]">Açık</span>
                      ) : (
                        <>
                          <div
                            className={cn(
                              'font-num font-bold',
                              trade.netPnl > 0
                                ? 'text-emerald-500'
                                : trade.netPnl < 0
                                  ? 'text-rose-400'
                                  : 'text-[var(--text-primary)]'
                            )}
                          >
                            {formatUSD(trade.netPnl, { showSign: true })}
                          </div>
                          <div className="font-num text-[10px] text-[var(--text-muted)]">
                            {formatPercent(trade.pnlPercent, { showSign: true })}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectTrade(trade)}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          title="Detayları incele"
                          aria-label="Detayları incele"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTrade(trade);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                          title="Düzenle"
                          aria-label="Düzenle"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === trade.id}
                          onClick={() => handleDelete(trade)}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          title="Sil"
                          aria-label="Sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        </>
      )}

      {/* Trade Inspector Modal */}
      <Modal
        open={Boolean(inspectTrade)}
        onClose={() => setInspectTrade(null)}
        title={inspectTrade ? `${inspectTrade.symbol} — İşlem Detayı` : ''}
        subtitle={
          inspectTrade
            ? `${MARKET_LABELS[inspectTrade.market]} · ${formatDateTR(inspectTrade.entryDate, true)}`
            : undefined
        }
        size="lg"
      >
        {inspectTrade && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4">
              <div className="flex items-center gap-2">
                <Badge variant={inspectTrade.direction === 'long' ? 'profit' : 'loss'}>
                  {inspectTrade.direction === 'long' ? 'LONG' : 'SHORT'}
                </Badge>
                <Badge variant={inspectTrade.status === 'open' ? 'warning' : 'neutral'}>
                  {inspectTrade.status === 'open' ? 'Açık Pozisyon' : 'Kapalı İşlem'}
                </Badge>
                {inspectTrade.strategy && <Badge variant="info">{inspectTrade.strategy}</Badge>}
              </div>
              <div className="text-right">
                <p
                  className={cn(
                    'font-num text-xl font-bold',
                    inspectTrade.netPnl > 0
                      ? 'text-emerald-500'
                      : inspectTrade.netPnl < 0
                        ? 'text-rose-400'
                        : 'text-[var(--text-primary)]'
                  )}
                >
                  {inspectTrade.status === 'open'
                    ? 'Açık'
                    : formatUSD(inspectTrade.netPnl, { showSign: true })}
                </p>
                <p className="font-num text-xs text-[var(--text-muted)]">
                  {formatPercent(inspectTrade.pnlPercent, { showSign: true })} ·{' '}
                  {formatRR(inspectTrade.riskReward)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3">
                <span className="text-[var(--text-muted)] block text-[10px]">Giriş Fiyatı</span>
                <span className="font-num font-semibold mt-0.5 block">
                  {formatPrice(inspectTrade.entryPrice)}
                </span>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3">
                <span className="text-[var(--text-muted)] block text-[10px]">Çıkış Fiyatı</span>
                <span className="font-num font-semibold mt-0.5 block">
                  {formatPrice(inspectTrade.exitPrice)}
                </span>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3">
                <span className="text-[var(--text-muted)] block text-[10px]">Stop Loss / TP</span>
                <span className="font-num font-semibold mt-0.5 block">
                  {formatPrice(inspectTrade.stopLoss)} / {formatPrice(inspectTrade.takeProfit)}
                </span>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3">
                <span className="text-[var(--text-muted)] block text-[10px]">Miktar · Komisyon</span>
                <span className="font-num font-semibold mt-0.5 block">
                  {inspectTrade.quantity} · {formatUSD(inspectTrade.commission)}
                </span>
              </div>
            </div>

            {(inspectTrade.emotions.length > 0 || inspectTrade.mistakes.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {inspectTrade.emotions.map((em) => (
                  <Badge key={em} variant="info">
                    Duygu: {em}
                  </Badge>
                ))}
                {inspectTrade.mistakes.map((ms) => (
                  <Badge key={ms} variant="loss">
                    Hata: {ms}
                  </Badge>
                ))}
              </div>
            )}

            {inspectedPlaybook && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold">Playbook: {inspectedPlaybook.name}</span>
                  <Badge variant="profit">Uyum: %{inspectTrade.ruleComplianceScore ?? 0}</Badge>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {inspectedPlaybook.rules.map((r) => {
                    const ok = inspectTrade.checkedRuleIds.includes(r.id);
                    return (
                      <li
                        key={r.id}
                        className={cn(
                          'flex items-center gap-2',
                          ok ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] line-through'
                        )}
                      >
                        <CheckCircle2
                          className={cn('h-3.5 w-3.5 shrink-0', ok ? 'text-emerald-500' : 'opacity-30')}
                        />
                        {r.text}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {(inspectTrade.preBias ||
              inspectTrade.postBias ||
              inspectTrade.preBiasNote ||
              inspectTrade.postBiasNote) && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5 text-emerald-500" />
                    Piyasa Yönü (Öncesi Bias &amp; Sonrası Bias)
                  </span>
                  {inspectTrade.preBias && inspectTrade.postBias && (
                    <Badge variant={inspectTrade.preBias === inspectTrade.postBias ? 'profit' : 'warning'}>
                      {inspectTrade.preBias === inspectTrade.postBias
                        ? 'Bias İsabetli'
                        : 'Bias Değişti'}
                    </Badge>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)] block">Öncesi Bias</span>
                    {inspectTrade.preBias ? (
                      <Badge variant={getBiasBadgeVariant(inspectTrade.preBias)}>
                        {BIAS_LABELS[inspectTrade.preBias]}
                      </Badge>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                    {inspectTrade.preBiasNote && (
                      <p className="text-[11px] text-[var(--text-secondary)] pt-1 leading-relaxed">
                        {inspectTrade.preBiasNote}
                      </p>
                    )}
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)] block">Sonrası Bias</span>
                    {inspectTrade.postBias ? (
                      <Badge variant={getBiasBadgeVariant(inspectTrade.postBias)}>
                        {BIAS_LABELS[inspectTrade.postBias]}
                      </Badge>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                    {inspectTrade.postBiasNote && (
                      <p className="text-[11px] text-[var(--text-secondary)] pt-1 leading-relaxed">
                        {inspectTrade.postBiasNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {(inspectTrade.preTradeNotes || inspectTrade.postTradeNotes) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    İşlem Öncesi Notlar
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                    {inspectTrade.preTradeNotes || '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    İşlem Sonrası Değerlendirme
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                    {inspectTrade.postTradeNotes || '—'}
                  </p>
                </div>
              </div>
            )}

            {inspectTrade.screenshotUrl && (
              <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-black/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={inspectTrade.screenshotUrl}
                  alt={`${inspectTrade.symbol} grafik ekran görüntüsü`}
                  className="w-full max-h-[420px] object-contain"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const t = inspectTrade;
                  setInspectTrade(null);
                  setEditingTrade(t);
                  setFormOpen(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Düzenle
              </Button>
              <Button variant="danger" size="sm" onClick={() => handleDelete(inspectTrade)}>
                <Trash2 className="h-3.5 w-3.5" />
                Sil
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modals */}
      <TradeFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTrade(null);
        }}
        editingTrade={editingTrade}
      />
      <CsvImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

export default function TradesJournalPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <TradesJournalContent />
    </Suspense>
  );
}
