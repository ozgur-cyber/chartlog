'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Ban,
  BellRing,
  CheckCircle2,
  Clock,
  Crown,
  Image as ImageIcon,
  Lock,
  Megaphone,
  MessageCircle,
  Pin,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  adminDeleteComment,
  adminDeletePost,
  banCommunityUser,
  fetchAdminHealth,
  fetchAdminOverview,
  saveSiteAnnouncement,
  sendAdminBroadcastPush,
  toggleAdminPinPost,
  unbanCommunityUser,
  type AdminOverviewResponse,
  type HealthServiceItem,
  type SiteAnnouncement,
} from '@/lib/admin';
import { cn } from '@/lib/format';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/Primitives';

type AdminTab = 'overview' | 'moderation' | 'users' | 'broadcast' | 'health';

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function AdminPanelPage() {
  const { profile, isDemoMode } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [unauthorized, setUnauthorized] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);

  // Moderation filters & confirmation
  const [postQuery, setPostQuery] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'delete_post'; postId: string; label: string }
    | { kind: 'delete_comment'; postId: string; commentId: string; label: string }
    | { kind: 'ban_user'; communityHash: string; username: string }
    | null
  >(null);
  const [banReasonInput, setBanReasonInput] = useState('Topluluk kurallarına aykırı davranış');

  // Announcement form state
  const [annActive, setAnnActive] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annTone, setAnnTone] = useState<SiteAnnouncement['tone']>('emerald');
  const [annLinkUrl, setAnnLinkUrl] = useState('');
  const [annLinkLabel, setAnnLinkLabel] = useState('');
  const [savingAnn, setSavingAnn] = useState(false);

  // Broadcast Push form state
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushUrl, setPushUrl] = useState('/topluluk/');
  const [sendingPush, setSendingPush] = useState(false);

  // Health state
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthCheckedAt, setHealthCheckedAt] = useState<string | null>(null);
  const [services, setServices] = useState<HealthServiceItem[]>([]);

  const hydrateAnnouncementForm = (ann: SiteAnnouncement | null) => {
    setAnnActive(Boolean(ann?.active));
    setAnnTitle(ann?.title || '');
    setAnnMessage(ann?.message || '');
    setAnnTone(ann?.tone || 'emerald');
    setAnnLinkUrl(ann?.linkUrl || '');
    setAnnLinkLabel(ann?.linkLabel || '');
  };

  const missingAuth = isDemoMode || !profile;

  const loadOverview = useCallback(
    async (isManual = false) => {
      if (missingAuth) return;
      if (isManual) setRefreshing(true);
      try {
        const data = await fetchAdminOverview();
        setOverview(data);
        setUnauthorized(null);
        hydrateAnnouncementForm(data.announcement);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Admin paneli yüklenemedi.';
        setUnauthorized(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [missingAuth]
  );

  const runHealthCheck = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await fetchAdminHealth();
      setServices(res.services);
      setHealthCheckedAt(res.checkedAt);
    } catch (err) {
      toast.error(
        'Sağlık testi başarısız',
        err instanceof Error ? err.message : 'Servisler kontrol edilemedi.'
      );
    } finally {
      setHealthLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (missingAuth) return;
    let active = true;
    async function init() {
      try {
        const data = await fetchAdminOverview();
        if (!active) return;
        setOverview(data);
        setUnauthorized(null);
        hydrateAnnouncementForm(data.announcement);
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Admin paneli yüklenemedi.';
        setUnauthorized(msg);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [missingAuth]);

  const filteredPosts = useMemo(() => {
    const list = overview?.posts || [];
    const q = postQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) =>
      `${p.symbol} ${p.title} ${p.body} ${p.authorUsername}`.toLowerCase().includes(q)
    );
  }, [overview?.posts, postQuery]);

  const filteredUsers = useMemo(() => {
    const list = overview?.users || [];
    const q = userQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((u) =>
      `${u.username} ${u.email || ''}`.toLowerCase().includes(q)
    );
  }, [overview?.users, userQuery]);

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (annActive && !annMessage.trim()) {
      toast.error('Duyuru metni gerekli', 'Aktif duyuru yayınlamak için metin yazmalısın.');
      return;
    }
    setSavingAnn(true);
    try {
      const saved = await saveSiteAnnouncement({
        active: annActive,
        title: annTitle.trim(),
        message: annMessage.trim(),
        tone: annTone,
        linkUrl: annLinkUrl.trim(),
        linkLabel: annLinkLabel.trim(),
      });
      hydrateAnnouncementForm(saved);
      window.dispatchEvent(new Event('chartlog-announcement-updated'));
      toast.success(
        saved.active ? 'Üst duyuru bandı yayınlandı!' : 'Üst duyuru bandı kapatıldı',
        saved.active ? 'Tüm kullanıcılar duyuruyu sitenin üstünde görecek.' : undefined
      );
      void loadOverview(false);
    } catch (err) {
      toast.error('Kaydedilemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pushTitle.trim() || !pushBody.trim()) {
      toast.error('Başlık ve mesaj gerekli');
      return;
    }
    setSendingPush(true);
    try {
      const res = await sendAdminBroadcastPush({
        title: pushTitle.trim(),
        body: pushBody.trim(),
        url: pushUrl,
      });
      toast.success(
        `Bildirim ${res.sent} cihaza gönderildi!`,
        res.totalSubscribers === 0
          ? 'Şu an kayıtlı push abonesi bulunmuyor.'
          : res.failed > 0
            ? `${res.failed} cihaza iletilemedi.`
            : 'Tüm abonelere başarıyla ulaştı.'
      );
      setPushTitle('');
      setPushBody('');
      void loadOverview(false);
    } catch (err) {
      toast.error('Gönderilemedi', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setSendingPush(false);
    }
  };

  const handlePinPost = async (postId: string) => {
    setBusyId(`pin-${postId}`);
    try {
      const pinned = await toggleAdminPinPost(postId);
      toast.success(pinned ? 'Paylaşım sabitlendi' : 'Sabitleme kaldırıldı');
      await loadOverview(false);
    } catch (err) {
      toast.error('İşlem başarısız', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnban = async (communityHash: string, username: string) => {
    setBusyId(`unban-${communityHash}`);
    try {
      await unbanCommunityUser(communityHash);
      toast.success(`@${username} engeli kaldırıldı`);
      await loadOverview(false);
    } catch (err) {
      toast.error('İşlem başarısız', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyId(null);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setBusyId('confirm');
    try {
      if (confirmAction.kind === 'delete_post') {
        await adminDeletePost(confirmAction.postId);
        toast.info('Paylaşım silindi');
      } else if (confirmAction.kind === 'delete_comment') {
        await adminDeleteComment(confirmAction.postId, confirmAction.commentId);
        toast.info('Yorum silindi');
      } else if (confirmAction.kind === 'ban_user') {
        await banCommunityUser(
          confirmAction.communityHash,
          confirmAction.username,
          banReasonInput.trim() || 'Topluluk kurallarına aykırı davranış'
        );
        toast.warning(`@${confirmAction.username} topluluktan engellendi`);
      }
      setConfirmAction(null);
      await loadOverview(false);
    } catch (err) {
      toast.error('İşlem başarısız', err instanceof Error ? err.message : 'Hata oluştu.');
    } finally {
      setBusyId(null);
    }
  };

  if (!missingAuth && loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (missingAuth || unauthorized || !overview) {
    return (
      <Card className="p-6 sm:p-10 max-w-lg mx-auto mt-8 text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto">
          <Lock className="h-7 w-7 text-rose-400" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-[var(--text-primary)]">Yetkisiz Erişim</h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {missingAuth
              ? 'Admin paneline yalnızca Kurucu (@Rico17PM) hesabıyla giriş yaparak erişebilirsin.'
              : unauthorized ||
                'Bu yönetim paneli yalnızca ChartLog Kurucu (@Rico17PM) hesabına kilitlidir.'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-2">
          <Link href="/dashboard">
            <Button size="sm" variant="secondary">
              Ana Panele Dön
            </Button>
          </Link>
          {isDemoMode && (
            <Link href="/giris">
              <Button size="sm">Giriş Yap</Button>
            </Link>
          )}
        </div>
      </Card>
    );
  }

  const { stats } = overview;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="h-8 w-8 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
              <Crown className="h-4 w-4 text-amber-400" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              ChartLog Admin Panel
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-0.5 text-[10px] font-bold text-amber-400">
              <ShieldCheck className="h-3 w-3" />
              Kurucu · @{profile?.username}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Canlı trafik, topluluk moderasyonu, üye yönetimi, anlık bildirim ve sistem kontrolleri.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            size="sm"
            variant="secondary"
            loading={refreshing}
            onClick={() => void loadOverview(true)}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Yenile</span>
          </Button>
        </div>
      </div>

      {/* Scrollable Tabs (Mobile-friendly) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {(
          [
            { id: 'overview', label: 'Özet', icon: Activity },
            { id: 'moderation', label: `Topluluk (${stats.totalPosts})`, icon: ShieldAlert },
            { id: 'users', label: `Üyeler (${stats.registeredCount})`, icon: Users },
            { id: 'broadcast', label: 'Duyuru & Push', icon: Megaphone },
            { id: 'health', label: 'Sistem Sağlığı', icon: Radio },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id === 'health' && services.length === 0 && !healthLoading) {
                  void runHealthCheck();
                }
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                active
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Anlık Aktif</span>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className="font-num text-2xl font-bold text-emerald-500 mt-1">{stats.activeNow}</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Son 90 sn içinde çevrimiçi</p>
            </Card>

            <Card className="p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Kayıtlı Üye</span>
                <Users className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <p className="font-num text-2xl font-bold text-[var(--text-primary)] mt-1">
                {stats.registeredCount}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                {stats.bannedUsers > 0 ? `${stats.bannedUsers} engelli üye` : 'Engelli üye yok'}
              </p>
            </Card>

            <Card className="p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Push Abonesi</span>
                <BellRing className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <p className="font-num text-2xl font-bold text-amber-400 mt-1">
                {stats.pushSubscribers}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Bildirim alan aktif cihaz</p>
            </Card>

            <Card className="p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Topluluk Aktivitesi</span>
                <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              <p className="font-num text-2xl font-bold text-[var(--text-primary)] mt-1">
                {stats.totalPosts}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                {stats.totalComments} yorum · {stats.pinnedPosts} sabitli · {stats.communityImages} görsel
              </p>
            </Card>
          </div>

          {/* Quick Actions + Audit Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-amber-400" />
                  Aktif Duyuru Durumu
                </h2>
                <Button size="xs" variant="secondary" onClick={() => setTab('broadcast')}>
                  Düzenle
                </Button>
              </div>
              {overview.announcement?.active ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1">
                  <p className="font-bold text-emerald-400">
                    {overview.announcement.title || 'Aktif Site Duyurusu'}
                  </p>
                  <p className="text-[var(--text-primary)]">{overview.announcement.message}</p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Güncellendi: {formatShortDate(overview.announcement.updatedAt)}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Şu an yayında bir üst duyuru bandı yok. Duyuru &amp; Push sekmesinden anında yayınlayabilirsin.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button size="sm" variant="secondary" onClick={() => setTab('broadcast')}>
                  <BellRing className="h-3.5 w-3.5" />
                  <span>Toplu Bildirim At</span>
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setTab('health')}>
                  <Radio className="h-3.5 w-3.5" />
                  <span>Sistem Testi</span>
                </Button>
              </div>
            </Card>

            <Card className="p-4 space-y-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Clock className="h-4 w-4 text-sky-400" />
                Son Yönetici İşlemleri
              </h2>
              {overview.auditLog.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Henüz yönetici işlem kaydı bulunmuyor.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {overview.auditLog.slice(0, 12).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/70 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{entry.action}</span>
                        <span className="text-[10px] font-num text-[var(--text-muted)] shrink-0">
                          {formatShortDate(entry.at)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 break-words">
                        {entry.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: COMMUNITY MODERATION */}
      {tab === 'moderation' && (
        <div className="space-y-3.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={postQuery}
              onChange={(e) => setPostQuery(e.target.value)}
              placeholder="Paylaşımlarda sembol, başlık veya @kullanıcı ara..."
              className="input-base !pl-8 !py-2 !text-xs w-full"
            />
          </div>

          {filteredPosts.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-6 w-6" />}
              title="Paylaşım bulunamadı"
              description="Arama filtresini temizleyerek tüm topluluk paylaşımlarını görebilirsin."
            />
          ) : (
            <div className="space-y-3">
              {filteredPosts.map((post) => {
                const commentsExpanded = expandedCommentsPostId === post.id;
                return (
                  <Card
                    key={post.id}
                    className={cn(
                      'p-4 space-y-2.5',
                      post.isPinned && 'border-amber-500/40 bg-amber-500/[0.03]'
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {post.isPinned && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">
                              <Pin className="h-2.5 w-2.5" />
                              Sabitli
                            </span>
                          )}
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            @{post.authorUsername}
                          </span>
                          <span className="rounded bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-num font-bold">
                            {post.symbol}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] font-num">
                            {formatShortDate(post.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">{post.title}</p>
                        {post.body && (
                          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                            {post.body}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-num text-[var(--text-muted)]">
                          {post.entryPrice && <span>Giriş: {post.entryPrice}</span>}
                          {post.stopLoss && <span>SL: {post.stopLoss}</span>}
                          {post.takeProfit && <span>TP: {post.takeProfit}</span>}
                          {post.imageUrl && (
                            <span className="inline-flex items-center gap-0.5 text-sky-400">
                              <ImageIcon className="h-3 w-3" />
                              Görselli
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="xs"
                          variant={post.isPinned ? 'primary' : 'secondary'}
                          loading={busyId === `pin-${post.id}`}
                          onClick={() => void handlePinPost(post.id)}
                        >
                          <Pin className="h-3 w-3" />
                          <span>{post.isPinned ? 'Sabitli' : 'Sabitle'}</span>
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          onClick={() =>
                            setConfirmAction({
                              kind: 'delete_post',
                              postId: post.id,
                              label: `@${post.authorUsername} · ${post.symbol} · ${post.title}`,
                            })
                          }
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Sil</span>
                        </Button>
                      </div>
                    </div>

                    {/* Comments Moderation Toggle */}
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCommentsPostId(commentsExpanded ? null : post.id)
                        }
                        className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>
                          {post.comments.length} Yorum {post.comments.length > 0 && (commentsExpanded ? '(Gizle)' : '(Yönet)')}
                        </span>
                      </button>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {post.likedBy.length} beğeni
                      </span>
                    </div>

                    {commentsExpanded && post.comments.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-start justify-between gap-2 rounded-lg bg-[var(--bg-surface-alt)] px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[11px]">@{c.authorUsername}</span>{' '}
                              <span className="text-[10px] text-[var(--text-muted)] font-num">
                                · {formatShortDate(c.createdAt)}
                              </span>
                              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 break-words">
                                {c.text}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  kind: 'delete_comment',
                                  postId: post.id,
                                  commentId: c.id,
                                  label: `@${c.authorUsername}: ${c.text.slice(0, 80)}`,
                                })
                              }
                              className="p-1.5 rounded-md text-rose-400 hover:bg-rose-500/15 shrink-0 cursor-pointer"
                              aria-label="Yorumu sil"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: USER MANAGEMENT */}
      {tab === 'users' && (
        <div className="space-y-3.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="@kullanıcı adı veya e-posta ara..."
              className="input-base !pl-8 !py-2 !text-xs w-full"
            />
          </div>

          <div className="space-y-2.5">
            {filteredUsers.map((u) => (
              <Card key={u.id} className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={cn(
                      'h-10 w-10 rounded-xl border flex items-center justify-center text-xs font-bold uppercase shrink-0 relative',
                      u.isAdmin
                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                        : u.isBanned
                          ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                          : 'bg-emerald-500/12 border-emerald-500/25 text-emerald-500'
                    )}
                  >
                    {u.username.slice(0, 2)}
                    {u.isOnline && (
                      <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-[var(--bg-surface)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        @{u.username}
                      </span>
                      {u.isAdmin && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">
                          <Crown className="h-2.5 w-2.5" />
                          Kurucu
                        </span>
                      )}
                      {u.isBanned && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 border border-rose-500/35 px-1.5 py-0.5 text-[9px] font-bold text-rose-400">
                          <Ban className="h-2.5 w-2.5" />
                          Engelli
                        </span>
                      )}
                      {u.isOnline && (
                        <span className="text-[10px] font-semibold text-emerald-500">Çevrimiçi</span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {u.email || 'E-posta gizli / henüz giriş yapmadı'}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)] mt-0.5 font-num">
                      {u.postsCount} paylaşım · {u.commentsCount} yorum
                      {u.lastSeen ? ` · Son görülme: ${formatShortDate(u.lastSeen)}` : ''}
                    </p>
                    {u.isBanned && u.banReason && (
                      <p className="text-[10px] text-rose-400 mt-0.5">Sebep: {u.banReason}</p>
                    )}
                  </div>
                </div>

                {!u.isAdmin && u.communityHash && (
                  <div className="shrink-0">
                    {u.isBanned ? (
                      <Button
                        size="xs"
                        variant="secondary"
                        loading={busyId === `unban-${u.communityHash}`}
                        onClick={() => void handleUnban(u.communityHash!, u.username)}
                      >
                        <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Engeli Kaldır</span>
                      </Button>
                    ) : (
                      <Button
                        size="xs"
                        variant="danger"
                        onClick={() => {
                          setBanReasonInput('Topluluk kurallarına aykırı davranış');
                          setConfirmAction({
                            kind: 'ban_user',
                            communityHash: u.communityHash!,
                            username: u.username,
                          });
                        }}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Topluluktan Engelle</span>
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ANNOUNCEMENT & PUSH BROADCAST */}
      {tab === 'broadcast' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Site-wide Top Announcement Banner */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Site İçi Üst Duyuru Bandı
                </h2>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={annActive}
                  onChange={(e) => setAnnActive(e.target.checked)}
                  className="accent-emerald-500 h-4 w-4"
                />
                <span className={annActive ? 'text-emerald-500' : 'text-[var(--text-muted)]'}>
                  {annActive ? 'Yayında' : 'Pasif'}
                </span>
              </label>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Başlık (Opsiyonel)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Örn: Yeni Özellik"
                  className="input-base !text-xs w-full"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Duyuru Metni *
                </label>
                <textarea
                  rows={2}
                  maxLength={260}
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  placeholder="Örn: Artık TradingView ve MT5 grafik fotoğraflarını yükleyip sayıları otomatik okutabilirsin!"
                  className="input-base !text-xs w-full resize-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Renk Teması
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'emerald', label: 'Yeşil', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400' },
                      { id: 'sky', label: 'Mavi', cls: 'border-sky-500/40 bg-sky-500/15 text-sky-400' },
                      { id: 'amber', label: 'Sarı', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-400' },
                      { id: 'rose', label: 'Kırmızı', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-400' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAnnTone(t.id)}
                      className={cn(
                        'rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer transition-colors',
                        annTone === t.id
                          ? t.cls
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-muted)]'
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">
                    Yönlendirme Linki (Opsiyonel)
                  </label>
                  <input
                    type="text"
                    value={annLinkUrl}
                    onChange={(e) => setAnnLinkUrl(e.target.value)}
                    placeholder="/topluluk"
                    className="input-base !text-xs w-full"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">
                    Buton Metni
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={annLinkLabel}
                    onChange={(e) => setAnnLinkLabel(e.target.value)}
                    placeholder="İncele"
                    className="input-base !text-xs w-full"
                  />
                </div>
              </div>

              <Button type="submit" size="sm" loading={savingAnn} className="w-full">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{annActive ? 'Duyuruyu Kaydet & Yayınla' : 'Duyuruyu Pasife Al'}</span>
              </Button>
            </form>
          </Card>

          {/* Broadcast Web Push Notification */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Anlık Push Bildirimi Gönder
                </h2>
              </div>
              <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-num font-bold text-amber-400">
                {stats.pushSubscribers} Cihaz
              </span>
            </div>

            <form onSubmit={handleSendPush} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Bildirim Başlığı *
                </label>
                <input
                  type="text"
                  required
                  maxLength={90}
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  placeholder="Örn: 🚨 Yeni XAUUSD Kurulumu Paylaşıldı"
                  className="input-base !text-xs w-full"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Bildirim Mesajı *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={240}
                  value={pushBody}
                  onChange={(e) => setPushBody(e.target.value)}
                  placeholder="Telefon ekranında görünecek kısa ve net mesaj..."
                  className="input-base !text-xs w-full resize-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                  Tıklanınca Açılacak Sayfa
                </label>
                <select
                  value={pushUrl}
                  onChange={(e) => setPushUrl(e.target.value)}
                  className="input-base !text-xs w-full"
                >
                  <option value="/topluluk/">ChartLog Topluluk (/topluluk/)</option>
                  <option value="/ekonomik-takvim/">Ekonomik Takvim &amp; Haberler</option>
                  <option value="/dashboard/">Ana Panel (/dashboard/)</option>
                  <option value="/islemler/">İşlem Günlüğü (/islemler/)</option>
                  <option value="/gunluk-plan/">Sabah Rutini &amp; Plan</option>
                </select>
              </div>

              <Button type="submit" size="sm" loading={sendingPush} className="w-full">
                <Send className="h-3.5 w-3.5" />
                <span>Tüm Abonelere Anlık Gönder ({stats.pushSubscribers})</span>
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* TAB 5: SYSTEM HEALTH */}
      {tab === 'health' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Canlı Servis Durumu ve Gecikme Testi
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {healthCheckedAt
                  ? `Son kontrol: ${formatShortDate(healthCheckedAt)}`
                  : 'Tüm arka uç servislerini canlı olarak test et.'}
              </p>
            </div>
            <Button size="sm" loading={healthLoading} onClick={() => void runHealthCheck()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tüm Servisleri Test Et</span>
            </Button>
          </div>

          {healthLoading && services.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {services.map((svc) => (
                <Card key={svc.name} className="p-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {svc.status === 'ok' ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : svc.status === 'warn' ? (
                      <AlertTriangle className="h-4.5 w-4.5 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4.5 w-4.5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)]">{svc.name}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 break-words">
                        {svc.detail}
                      </p>
                    </div>
                  </div>
                  {svc.latencyMs > 0 && (
                    <span className="rounded-md bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-num font-semibold text-[var(--text-muted)] shrink-0">
                      {svc.latencyMs} ms
                    </span>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busyId) setConfirmAction(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                {confirmAction.kind === 'ban_user' ? (
                  <Ban className="h-5 w-5 text-rose-400" />
                ) : (
                  <Trash2 className="h-5 w-5 text-rose-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {confirmAction.kind === 'ban_user'
                    ? `@${confirmAction.username} engellensin mi?`
                    : confirmAction.kind === 'delete_post'
                      ? 'Bu paylaşım silinsin mi?'
                      : 'Bu yorum silinsin mi?'}
                </h3>
                {confirmAction.kind !== 'ban_user' ? (
                  <p className="text-xs text-[var(--text-secondary)] mt-1 break-words">
                    {confirmAction.label}
                  </p>
                ) : (
                  <div className="mt-2">
                    <label className="text-[10px] text-[var(--text-muted)] block mb-1">
                      Engelleme Sebebi
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={banReasonInput}
                      onChange={(e) => setBanReasonInput(e.target.value)}
                      className="input-base !py-1.5 !text-xs w-full"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busyId === 'confirm'}
                onClick={() => setConfirmAction(null)}
              >
                Vazgeç
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={busyId === 'confirm'}
                onClick={() => void executeConfirmAction()}
              >
                <span>{confirmAction.kind === 'ban_user' ? 'Evet, Engelle' : 'Evet, Sil'}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
