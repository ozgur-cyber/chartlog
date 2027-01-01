import { supabase } from '@/lib/supabase/client';
import type { MarketType } from '@/types';

export type CommunityPostType = 'bias' | 'setup' | 'trade';
export type CommunityDirection = 'long' | 'short' | 'neutral';
export type CommunityTimeframe = '5m' | '15m' | '1H' | '4H' | '1D' | '1W';
export type SetupStatus = 'waiting' | 'active' | 'tp_hit' | 'sl_hit' | 'cancelled';

export interface CommunityComment {
  id: string;
  authorUsername: string;
  authorAvatarUrl?: string | null;
  authorIsAdmin?: boolean;
  isOwner: boolean;
  canModerate?: boolean;
  text: string;
  createdAt: string;
  editedAt: string | null;
}

export interface CommunityPost {
  id: string;
  authorUsername: string;
  authorAvatarUrl?: string | null;
  authorIsAdmin?: boolean;
  isOwner: boolean;
  canModerate?: boolean;
  isPinned?: boolean;
  type: CommunityPostType;
  symbol: string;
  market: MarketType;
  direction: CommunityDirection;
  timeframe: CommunityTimeframe;
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  exitPrice: number | null;
  plannedRR: number | null;
  resultText: string;
  hideUsdAmount: boolean;
  setupStatus: SetupStatus;
  title: string;
  body: string;
  chartUrl: string | null;
  imageUrl?: string | null;
  likesCount: number;
  likedByMe: boolean;
  comments: CommunityComment[];
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
}

export interface CreateCommunityPostInput {
  type: CommunityPostType;
  symbol: string;
  market: MarketType;
  direction: CommunityDirection;
  timeframe: CommunityTimeframe;
  entryPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  exitPrice?: number | null;
  resultText?: string;
  hideUsdAmount?: boolean;
  setupStatus?: SetupStatus;
  title: string;
  body: string;
  chartUrl?: string;
  imageUrl?: string;
}

export const COMMUNITY_ENDPOINT =
  'https://chartlog-admin-api-production.up.railway.app/community';

export const POST_TYPE_META: Record<
  CommunityPostType,
  { label: string; shortLabel: string; badgeClass: string; desc: string }
> = {
  bias: {
    label: 'Bias / Yön Analizi',
    shortLabel: 'Bias',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    desc: 'Piyasa yön beklentini ve üst zaman dilimi analizini paylaş.',
  },
  setup: {
    label: 'Aktif Kurulum (Fiyat Bekleniyor)',
    shortLabel: 'Aktif Kurulum',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
    desc: 'Fiyat giriş bölgesine gelmeden önce Giriş, SL ve TP seviyelerini paylaş.',
  },
  trade: {
    label: 'İşlem Paylaşımı',
    shortLabel: 'İşlem',
    badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
    desc: 'Açık veya tamamlanmış işlemini toplulukla paylaş.',
  },
};

export const SETUP_STATUS_META: Record<
  SetupStatus,
  { label: string; badgeClass: string }
> = {
  waiting: {
    label: 'Fiyat Bekleniyor',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  active: {
    label: 'İşlemde (Aktif)',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  },
  tp_hit: {
    label: 'TP Oldu',
    badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
  sl_hit: {
    label: 'SL Oldu',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  },
  cancelled: {
    label: 'İptal Edildi',
    badgeClass: 'bg-[var(--bg-surface-alt)] text-[var(--text-muted)] border-[var(--border-subtle)]',
  },
};

export const POPULAR_COMMUNITY_SYMBOLS = [
  'BTCUSDT',
  'XAUUSD',
  'EURUSD',
  'NAS100',
  'ETHUSDT',
  'SOLUSDT',
  'USOIL',
  'GBPUSD',
  'NVDA',
];

async function getAuthHeaders(includeJsonContentType = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  if (!supabase) return headers;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Ignore
  }
  return headers;
}

export async function fetchCommunityPosts(): Promise<CommunityPost[]> {
  const headers = await getAuthHeaders(false);
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Topluluk akışı alınamadı (${res.status})`);
  }
  const data = (await res.json()) as { ok?: boolean; posts?: CommunityPost[] };
  return Array.isArray(data.posts) ? data.posts : [];
}

export async function createCommunityPost(
  input: CreateCommunityPostInput
): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'create', ...input }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Paylaşım gönderilemedi.');
  }
  return data.post;
}

export async function toggleCommunityLike(postId: string): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'like', postId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Beğeni kaydedilemedi.');
  }
  return data.post;
}

export async function addCommunityComment(
  postId: string,
  text: string
): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'comment', postId, text }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Yorum gönderilemedi.');
  }
  return data.post;
}

export async function updateCommunitySetupStatus(
  postId: string,
  setupStatus: SetupStatus
): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'status', postId, setupStatus }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Durum güncellenemedi.');
  }
  return data.post;
}

export async function editCommunityComment(
  postId: string,
  commentId: string,
  text: string
): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'edit_comment', postId, commentId, text }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Yorum düzenlenemedi.');
  }
  return data.post;
}

export async function deleteCommunityComment(
  postId: string,
  commentId: string
): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'delete_comment', postId, commentId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Yorum silinemedi.');
  }
  return data.post;
}

export async function editCommunityPost(
  postId: string,
  patch: {
    title: string;
    body: string;
    entryPrice?: number | null;
    exitPrice?: number | null;
    stopLoss?: number | null;
    takeProfit?: number | null;
    resultText?: string;
    chartUrl?: string;
    imageUrl?: string;
  }
): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'edit_post', postId, ...patch }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Paylaşım düzenlenemedi.');
  }
  return data.post;
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'delete', postId }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Paylaşım silinemedi.');
  }
}

export async function toggleCommunityPin(postId: string): Promise<CommunityPost> {
  const headers = await getAuthHeaders();
  const res = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'pin', postId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    post?: CommunityPost;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.post) {
    throw new Error(data.error || 'Sabitleme durumu güncellenemedi.');
  }
  return data.post;
}

export function formatCommunityRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `${h} sa önce`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} gün önce`;
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
