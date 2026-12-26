'use client';

import React, { useMemo, useState } from 'react';
import { Briefcase, Plus, Pencil, Trash2, Clock, Building2, CheckCircle2 } from 'lucide-react';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatPercent, formatUSD } from '@/lib/format';
import { Badge, Button, Card, EmptyState, FieldLabel, Modal } from '@/components/ui/Primitives';
import {
  ACCOUNT_TYPE_LABELS,
  TIMEZONE_OPTIONS,
  type AccountType,
  type TradingAccount,
} from '@/types';

export default function PortfoliosPage() {
  const {
    accounts,
    trades,
    selectedAccountId,
    setSelectedAccountId,
    addAccount,
    editAccount,
    removeAccount,
  } = useData();
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TradingAccount | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('crypto');
  const [initialBalance, setInitialBalance] = useState('10000');
  const [timezone, setTimezone] = useState('Europe/Istanbul');
  const [broker, setBroker] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('crypto');
    setInitialBalance('10000');
    setTimezone('Europe/Istanbul');
    setBroker('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (acc: TradingAccount) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setInitialBalance(String(acc.initialBalance));
    setTimezone(acc.timezone || 'Europe/Istanbul');
    setBroker(acc.broker || '');
    setNotes(acc.notes || '');
    setModalOpen(true);
  };

  const accountStats = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number; wins: number; closed: number }>();
    for (const t of trades) {
      const cur = map.get(t.accountId) || { pnl: 0, count: 0, wins: 0, closed: 0 };
      cur.count++;
      if (t.status === 'closed') {
        cur.closed++;
        cur.pnl = Number((cur.pnl + t.netPnl).toFixed(2));
        if (t.netPnl > 0.005) cur.wins++;
      }
      map.set(t.accountId, cur);
    }
    return map;
  }, [trades]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(initialBalance);
    if (!name.trim()) {
      toast.error('Portföy adı gerekli');
      return;
    }
    if (!Number.isFinite(bal) || bal < 0) {
      toast.error('Geçerli bir USD başlangıç bakiyesi girin');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        initialBalance: bal,
        timezone,
        broker: broker.trim(),
        notes: notes.trim(),
      };
      if (editing) {
        await editAccount(editing.id, payload);
        toast.success('Portföy güncellendi', `${payload.name} bilgileri kaydedildi.`);
      } else {
        await addAccount(payload);
        toast.success('Yeni portföy oluşturuldu', `${payload.name} hesap listenize eklendi.`);
      }
      setModalOpen(false);
    } catch {
      toast.error('İşlem başarısız', 'Portföy kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (acc: TradingAccount) => {
    if (accounts.length <= 1) {
      toast.warning('Son hesap silinemez', 'En az bir aktif portföyünüz bulunmalıdır.');
      return;
    }
    try {
      await removeAccount(acc.id);
      toast.success('Portföy silindi', `${acc.name} kaldırıldı.`);
    } catch {
      toast.error('Silme hatası', 'Portföy silinemedi.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Portföyler &amp; Hesap Ayarları</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Kripto, Forex, Prop Firm veya Demo hesaplarınızı ayrı USD bakiyesi ve saat dilimiyle yönetin.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          Yeni Portföy Oluştur
        </Button>
      </div>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-5 w-5" />}
          title="Henüz portföy oluşturmadınız"
          description="İşlemlerinizi düzenli takip edebilmek için ilk USD işlem hesabınızı ekleyin."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Portföy Oluştur
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {accounts.map((acc) => {
            const st = accountStats.get(acc.id) || { pnl: 0, count: 0, wins: 0, closed: 0 };
            const equity = acc.initialBalance + st.pnl;
            const retPct = acc.initialBalance > 0 ? (st.pnl / acc.initialBalance) * 100 : 0;
            const winRate = st.closed > 0 ? (st.wins / st.closed) * 100 : 0;
            const isSelected = selectedAccountId === acc.id;

            return (
              <Card
                key={acc.id}
                className={cn(
                  'flex flex-col justify-between transition-all',
                  isSelected && 'border-emerald-500/45'
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-[var(--text-primary)]">{acc.name}</h2>
                        {isSelected && <Badge variant="profit">Aktif Filtre</Badge>}
                      </div>
                      <Badge variant="neutral" className="mt-1.5">
                        {ACCOUNT_TYPE_LABELS[acc.type]}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(acc)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                        title="Düzenle"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(acc)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3.5">
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Güncel Bakiye</span>
                      <span className="font-num text-base font-bold text-[var(--text-primary)]">
                        {formatUSD(equity)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Başlangıç (USD)</span>
                      <span className="font-num text-sm font-medium text-[var(--text-secondary)]">
                        {formatUSD(acc.initialBalance)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Net P&amp;L</span>
                      <span
                        className={cn(
                          'font-num text-sm font-bold',
                          st.pnl > 0
                            ? 'text-emerald-500'
                            : st.pnl < 0
                              ? 'text-rose-400'
                              : 'text-[var(--text-secondary)]'
                        )}
                      >
                        {formatUSD(st.pnl, { showSign: true })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Getiri / Win Rate</span>
                      <span className="font-num text-xs font-semibold text-[var(--text-primary)]">
                        {formatPercent(retPct, { showSign: true })} · %{winRate.toFixed(0)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <span>Saat Dilimi: {acc.timezone}</span>
                    </div>
                    {acc.broker && (
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        <span>Aracı Kurum / Borsa: {acc.broker}</span>
                      </div>
                    )}
                    {acc.notes && (
                      <p className="text-[11px] text-[var(--text-muted)] pt-1 leading-relaxed">
                        {acc.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-[11px] text-[var(--text-muted)] font-num">
                    {st.count} toplam işlem
                  </span>
                  <Button
                    size="xs"
                    variant={isSelected ? 'secondary' : 'outline'}
                    onClick={() => setSelectedAccountId(isSelected ? 'all' : acc.id)}
                  >
                    {isSelected ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        Seçili (Tümüne Dön)
                      </>
                    ) : (
                      'Bu Hesabı Filtrele'
                    )}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Account Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Portföyü Düzenle' : 'Yeni Portföy / Hesap Oluştur'}
        subtitle="Tüm hesap bakiyeleri yalnızca USD ($) üzerinden takip edilir"
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel required>Portföy / Hesap Adı</FieldLabel>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: FTMO 100K, Binance Futures, Demo Hesap"
              className="input-base"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel required>Hesap Türü</FieldLabel>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="input-base"
              >
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel required hint="USD ($)">
                Başlangıç Bakiyesi
              </FieldLabel>
              <input
                type="number"
                step="any"
                min="0"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="input-base font-num"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel required>Saat Dilimi</FieldLabel>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="input-base"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Aracı Kurum / Borsa</FieldLabel>
              <input
                type="text"
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                placeholder="Binance, FTMO, IBKR..."
                className="input-base"
              />
            </div>
          </div>

          <div>
            <FieldLabel>Hesap Notları / Risk Kuralları</FieldLabel>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Günlük maksimum kayıp limiti, hedef getiri vb."
              className="input-base resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              İptal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Güncelle' : 'Portföyü Oluştur'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
