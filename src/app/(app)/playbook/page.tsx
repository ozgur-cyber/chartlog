'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatUSD } from '@/lib/format';
import { Badge, Button, Card, EmptyState, FieldLabel, Modal } from '@/components/ui/Primitives';
import {
  MARKET_LABELS,
  PLAYBOOK_RULE_CATEGORY_LABELS,
  type MarketType,
  type Playbook,
  type PlaybookRule,
  type PlaybookRuleCategory,
} from '@/types';

export default function PlaybookPage() {
  const { playbooks, trades, addPlaybook, editPlaybook, removePlaybook } = useData();
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Playbook | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [market, setMarket] = useState<'all' | MarketType>('all');
  const [rules, setRules] = useState<PlaybookRule[]>([]);
  const [newRuleText, setNewRuleText] = useState('');
  const [newRuleCat, setNewRuleCat] = useState<PlaybookRuleCategory>('entry');
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setMarket('all');
    setRules([
      { id: `r-${Date.now()}-1`, text: 'Üst zaman dilimi trend yönü teyit edildi', category: 'entry' },
      { id: `r-${Date.now()}-2`, text: 'İşlem başına risk %1 limitini aşmıyor', category: 'risk' },
    ]);
    setNewRuleText('');
    setNewRuleCat('entry');
    setModalOpen(true);
  };

  const openEdit = (pb: Playbook) => {
    setEditing(pb);
    setName(pb.name);
    setDescription(pb.description);
    setMarket(pb.market);
    setRules(pb.rules);
    setNewRuleText('');
    setModalOpen(true);
  };

  const addRuleToDraft = () => {
    if (!newRuleText.trim()) return;
    setRules((prev) => [
      ...prev,
      { id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text: newRuleText.trim(), category: newRuleCat },
    ]);
    setNewRuleText('');
  };

  const removeRuleFromDraft = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Playbook adı gerekli');
      return;
    }
    if (rules.length === 0) {
      toast.error('En az bir kural eklemelisiniz');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        market,
        rules,
      };
      if (editing) {
        await editPlaybook(editing.id, payload);
        toast.success('Playbook güncellendi');
      } else {
        await addPlaybook(payload);
        toast.success('Yeni Playbook oluşturuldu');
      }
      setModalOpen(false);
    } catch {
      toast.error('Kayıt hatası', 'Playbook kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pb: Playbook) => {
    try {
      await removePlaybook(pb.id);
      toast.success('Playbook silindi', `"${pb.name}" kaldırıldı.`);
    } catch {
      toast.error('Silme hatası');
    }
  };

  // Compute live performance & compliance stats per Playbook
  const statsByPlaybook = useMemo(() => {
    const map = new Map<
      string,
      { count: number; netPnl: number; wins: number; closed: number; avgCompliance: number | null }
    >();
    for (const pb of playbooks) {
      const matched = trades.filter((t) => t.playbookId === pb.id);
      const closed = matched.filter((t) => t.status === 'closed');
      const netPnl = closed.reduce((acc, t) => acc + t.netPnl, 0);
      const wins = closed.filter((t) => t.netPnl > 0.005).length;
      const scored = matched.filter((t) => t.ruleComplianceScore !== null);
      const avgCompliance =
        scored.length > 0
          ? Math.round(scored.reduce((acc, t) => acc + (t.ruleComplianceScore || 0), 0) / scored.length)
          : null;
      map.set(pb.id, { count: matched.length, netPnl, wins, closed: closed.length, avgCompliance });
    }
    return map;
  }, [playbooks, trades]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">İşlem Kuralları Listesi (Playbook)</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Strateji kurallarınızı sistematik kontrol listelerine dönüştürün ve her işlemde kural
            uyumluluk skorunuzu (%) ölçün.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          Yeni Playbook Oluştur
        </Button>
      </div>

      {playbooks.length === 0 ? (
        <EmptyState
          icon={<BookOpenCheck className="h-5 w-5" />}
          title="Henüz Playbook oluşturmadınız"
          description="Kendi giriş, risk yönetimi, çıkış ve psikoloji kurallarınızı tanımlayın; yeni işlem eklerken tek tıkla kontrol edin."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              İlk Playbook&apos;u Oluştur
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {playbooks.map((pb) => {
            const st = statsByPlaybook.get(pb.id) || {
              count: 0,
              netPnl: 0,
              wins: 0,
              closed: 0,
              avgCompliance: null,
            };
            const winRate = st.closed > 0 ? (st.wins / st.closed) * 100 : 0;

            return (
              <Card key={pb.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-[var(--text-primary)]">{pb.name}</h2>
                        <Badge variant="neutral">
                          {pb.market === 'all' ? 'Tüm Piyasalar' : MARKET_LABELS[pb.market]}
                        </Badge>
                      </div>
                      {pb.description && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                          {pb.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(pb)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                        title="Düzenle"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(pb)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Performance Strip */}
                  <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3">
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Net P&amp;L</span>
                      <span
                        className={cn(
                          'font-num text-sm font-bold',
                          st.netPnl > 0
                            ? 'text-emerald-500'
                            : st.netPnl < 0
                              ? 'text-rose-400'
                              : 'text-[var(--text-primary)]'
                        )}
                      >
                        {formatUSD(st.netPnl, { showSign: true })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Win Rate</span>
                      <span className="font-num text-sm font-bold text-[var(--text-primary)]">
                        {st.closed > 0 ? `%${winRate.toFixed(1)}` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--text-muted)] block">Ort. Uyum Skoru</span>
                      <span className="font-num text-sm font-bold text-emerald-500">
                        {st.avgCompliance !== null ? `%${st.avgCompliance}` : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Rules List */}
                  <div className="mt-4 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Kontrol Kuralları ({pb.rules.length})
                    </p>
                    <ul className="space-y-1.5">
                      {pb.rules.map((rule) => (
                        <li
                          key={rule.id}
                          className="flex items-start justify-between gap-2 rounded-lg bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] px-3 py-2 text-xs"
                        >
                          <div className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span className="text-[var(--text-primary)]">{rule.text}</span>
                          </div>
                          <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                            {PLAYBOOK_RULE_CATEGORY_LABELS[rule.category]}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  Bu Playbook ile kaydedilen işlem sayısı: <strong className="font-num text-[var(--text-primary)]">{st.count}</strong>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Playbook Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Playbook Düzenle' : 'Yeni Playbook Oluştur'}
        subtitle="İşlem açmadan önce kontrol edeceğiniz kuralları tanımlayın"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <FieldLabel required>Playbook / Strateji Adı</FieldLabel>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn: Londra Likidite Süpürme"
                className="input-base"
                required
              />
            </div>
            <div>
              <FieldLabel>Piyasa Odağı</FieldLabel>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value as 'all' | MarketType)}
                className="input-base"
              >
                <option value="all">Tüm Piyasalar</option>
                {Object.entries(MARKET_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <FieldLabel>Açıklama</FieldLabel>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Stratejinin amacı, geçerli olduğu seanslar ve temel mantığı..."
              className="input-base resize-none"
            />
          </div>

          {/* Rules Builder */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-4 space-y-3">
            <FieldLabel required>Kural Listesi ({rules.length})</FieldLabel>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={newRuleCat}
                onChange={(e) => setNewRuleCat(e.target.value as PlaybookRuleCategory)}
                className="input-base sm:w-44 !text-xs"
              >
                {Object.entries(PLAYBOOK_RULE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addRuleToDraft();
                  }
                }}
                placeholder="Yeni kural yazın ve Ekle'ye basın..."
                className="input-base flex-1 !text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addRuleToDraft}>
                <Plus className="h-3.5 w-3.5" />
                Ekle
              </Button>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant="neutral">{PLAYBOOK_RULE_CATEGORY_LABELS[r.category]}</Badge>
                    <span className="truncate">{r.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRuleFromDraft(r.id)}
                    className="text-[var(--text-muted)] hover:text-rose-400 p-0.5 cursor-pointer"
                    aria-label="Kuralı kaldır"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              İptal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Değişiklikleri Kaydet' : 'Playbook Oluştur'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
