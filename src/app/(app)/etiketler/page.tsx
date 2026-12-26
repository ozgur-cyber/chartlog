'use client';

import React, { useMemo, useState } from 'react';
import { Tags, Plus, Pencil, Trash2, Brain, Compass, AlertTriangle } from 'lucide-react';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { cn, formatUSD } from '@/lib/format';
import { Badge, Button, Card, FieldLabel, Modal } from '@/components/ui/Primitives';
import type { CustomTag, TagCategory } from '@/types';

const COLOR_SWATCHES = [
  '#10b981',
  '#14b8a6',
  '#0ea5e9',
  '#06b6d4',
  '#22c55e',
  '#f59e0b',
  '#fb923c',
  '#f43f5e',
  '#ef4444',
  '#64748b',
];

const CATEGORY_META: Record<
  TagCategory,
  { title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }
> = {
  strategy: {
    title: 'Strateji Etiketleri',
    subtitle: 'Breakout, Scalp, Swing ve kendi özel stratejileriniz',
    icon: Compass,
  },
  emotion: {
    title: 'Duygu / Psikoloji Etiketleri',
    subtitle: 'İşlem anındaki ruh halinizi takip ederek psikolojik kalıpları keşfedin',
    icon: Brain,
  },
  mistake: {
    title: 'Hata Etiketleri',
    subtitle: 'Tekrarlanan disiplin hatalarını işaretleyin ve maliyetini görün',
    icon: AlertTriangle,
  },
};

export default function TagsManagerPage() {
  const { tags, trades, addTag, editTag, removeTag } = useData();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<TagCategory>('strategy');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomTag | null>(null);
  const [category, setCategory] = useState<TagCategory>('strategy');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#10b981');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const openCreate = (cat: TagCategory) => {
    setEditing(null);
    setCategory(cat);
    setName('');
    setColor(cat === 'mistake' ? '#f43f5e' : cat === 'emotion' ? '#0ea5e9' : '#10b981');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (tag: CustomTag) => {
    setEditing(tag);
    setCategory(tag.category);
    setName(tag.name);
    setColor(tag.color);
    setDescription(tag.description || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Etiket adı gerekli');
      return;
    }
    const duplicate = tags.some(
      (t) =>
        t.category === category &&
        t.name.toLowerCase() === name.trim().toLowerCase() &&
        t.id !== editing?.id
    );
    if (duplicate) {
      toast.error('Bu etiket zaten mevcut', 'Aynı kategoride farklı bir ad seçin.');
      return;
    }

    setSaving(true);
    try {
      const payload = { category, name: name.trim(), color, description: description.trim() };
      if (editing) {
        await editTag(editing.id, payload);
        toast.success('Etiket güncellendi');
      } else {
        await addTag(payload);
        toast.success('Yeni etiket eklendi');
      }
      setModalOpen(false);
    } catch {
      toast.error('İşlem başarısız');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tag: CustomTag) => {
    try {
      await removeTag(tag.id);
      toast.success('Etiket silindi', `"${tag.name}" kaldırıldı.`);
    } catch {
      toast.error('Silme hatası');
    }
  };

  // Compute usage & P&L stats per tag
  const tagStats = useMemo(() => {
    const map = new Map<string, { count: number; pnl: number; wins: number; closed: number }>();
    for (const tag of tags) {
      let count = 0;
      let pnl = 0;
      let wins = 0;
      let closed = 0;

      for (const tr of trades) {
        const hit =
          (tag.category === 'strategy' && tr.strategy === tag.name) ||
          (tag.category === 'emotion' && (tr.emotions || []).includes(tag.name)) ||
          (tag.category === 'mistake' && (tr.mistakes || []).includes(tag.name));
        if (!hit) continue;
        count++;
        if (tr.status === 'closed') {
          closed++;
          pnl += tr.netPnl;
          if (tr.netPnl > 0.005) wins++;
        }
      }
      map.set(tag.id, { count, pnl: Number(pnl.toFixed(2)), wins, closed });
    }
    return map;
  }, [tags, trades]);

  const currentList = useMemo(
    () => tags.filter((t) => t.category === activeTab),
    [tags, activeTab]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <Tags className="h-5 w-5 text-emerald-500" />
            Strateji, Duygu &amp; Hata Etiket Yönetimi
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Özel strateji, psikoloji ve hata etiketlerinizi oluşturun; her etiketin net USD etkisini izleyin.
          </p>
        </div>
        <Button size="sm" onClick={() => openCreate(activeTab)}>
          <Plus className="h-3.5 w-3.5" />
          Yeni Etiket Ekle
        </Button>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['strategy', 'emotion', 'mistake'] as TagCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const Icon = meta.icon;
          const count = tags.filter((t) => t.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveTab(cat)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition-all cursor-pointer',
                activeTab === cat
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-500'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{meta.title}</span>
              <span className="font-num text-[11px] opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Tags Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {currentList.map((tag) => {
          const st = tagStats.get(tag.id) || { count: 0, pnl: 0, wins: 0, closed: 0 };
          const wr = st.closed > 0 ? (st.wins / st.closed) * 100 : 0;

          return (
            <Card key={tag.id} padding="sm" className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color }}
                    />
                    <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {tag.name}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(tag)}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                      title="Düzenle"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(tag)}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      title="Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {tag.description && (
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                    {tag.description}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-num">
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{st.count} işlem</Badge>
                  {st.closed > 0 && (
                    <span className="text-[11px] text-[var(--text-muted)]">WR %{wr.toFixed(0)}</span>
                  )}
                </div>
                <span
                  className={cn(
                    'font-bold',
                    st.pnl > 0
                      ? 'text-emerald-500'
                      : st.pnl < 0
                        ? 'text-rose-400'
                        : 'text-[var(--text-muted)]'
                  )}
                >
                  {st.closed > 0 ? formatUSD(st.pnl, { showSign: true }) : '—'}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add/Edit Tag Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Etiketi Düzenle' : 'Yeni Etiket Oluştur'}
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel required>Kategori</FieldLabel>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TagCategory)}
              className="input-base"
            >
              <option value="strategy">Strateji</option>
              <option value="emotion">Duygu / Psikoloji</option>
              <option value="mistake">Hata</option>
            </select>
          </div>

          <div>
            <FieldLabel required>Etiket Adı</FieldLabel>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: ICT Silver Bullet, Sabırlı, Erken Çıkış..."
              className="input-base"
              required
            />
          </div>

          <div>
            <FieldLabel>Renk</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={cn(
                    'h-7 w-7 rounded-lg transition-transform cursor-pointer',
                    color === swatch ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-white scale-110' : 'opacity-80 hover:opacity-100'
                  )}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Renk ${swatch}`}
                />
              ))}
            </div>
          </div>

          <div>
            <FieldLabel>Kısa Açıklama</FieldLabel>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Opsiyonel açıklama..."
              className="input-base resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              İptal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Güncelle' : 'Etiketi Ekle'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
