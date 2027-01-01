import { supabase } from '@/lib/supabase/client';

export const ADMIN_API_BASE = 'https://chartlog-admin-api-production.up.railway.app';
export const ADMIN_ENDPOINT = `${ADMIN_API_BASE}/admin`;

export interface SiteAnnouncement {
  id: string;
  active: boolean;
  title: string;
  message: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
  linkUrl: string | null;
  linkLabel: string | null;
  updatedAt: string;
}

export interface AdminStatsSummary {
  activeNow: number;
  registeredCount: number;
  pushSubscribers: number;
  totalPosts: number;
  totalComments: number;
  pinnedPosts: number;
  bannedUsers: number;
  communityImages: number;
}

export interface AdminUserRow {
  id: string;
  communityHash: string | null;
  username: string;
  avatarUrl?: string | null;
  email: string | null;
  isOnline: boolean;
  isAdmin: boolean;
  isBanned: boolean;
  banReason: string | null;
  postsCount: number;
  commentsCount: number;
  firstSeen: string | null;
  lastSeen: string | null;
}

export interface AdminModerationComment {
  id: string;
  authorHash: string;
  authorUsername: string;
  text: string;
  createdAt: string;
  editedAt?: string | null;
}

export interface AdminModerationPost {
  id: string;
  authorHash: string;
  authorUsername: string;
  type: 'bias' | 'setup' | 'trade';
  symbol: string;
  market: string;
  direction: string;
  timeframe: string;
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  exitPrice: number | null;
  plannedRR: number | null;
  resultText: string;
  setupStatus: string;
  title: string;
  body: string;
  chartUrl: string | null;
  imageUrl?: string | null;
  isPinned?: boolean;
  likedBy: string[];
  comments: AdminModerationComment[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  detail: string;
  at: string;
}

export interface AdminOverviewResponse {
  ok: boolean;
  generatedAt: string;
  stats: AdminStatsSummary;
  announcement: SiteAnnouncement | null;
  users: AdminUserRow[];
  posts: AdminModerationPost[];
  auditLog: AdminAuditEntry[];
}

export interface HealthServiceItem {
  name: string;
  status: 'ok' | 'warn' | 'error';
  latencyMs: number;
  detail: string;
}

async function getAuthHeaders(includeJson = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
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

export async function fetchSiteAnnouncement(): Promise<SiteAnnouncement | null> {
  try {
    const res = await fetch(`${ADMIN_ENDPOINT}?action=announcement`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; announcement?: SiteAnnouncement | null };
    return data.announcement && data.announcement.active ? data.announcement : null;
  } catch {
    return null;
  }
}

export async function checkAdminStatus(): Promise<{
  authenticated: boolean;
  isAdmin: boolean;
  username: string | null;
}> {
  try {
    const headers = await getAuthHeaders(false);
    if (!headers.Authorization) {
      return { authenticated: false, isAdmin: false, username: null };
    }
    const res = await fetch(`${ADMIN_ENDPOINT}?action=me`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return { authenticated: false, isAdmin: false, username: null };
    const data = (await res.json()) as {
      authenticated?: boolean;
      isAdmin?: boolean;
      username?: string | null;
    };
    return {
      authenticated: Boolean(data.authenticated),
      isAdmin: Boolean(data.isAdmin),
      username: data.username || null,
    };
  } catch {
    return { authenticated: false, isAdmin: false, username: null };
  }
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const headers = await getAuthHeaders(false);
  const res = await fetch(`${ADMIN_ENDPOINT}?action=overview`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminOverviewResponse> & {
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Admin verileri alınamadı (${res.status})`);
  }
  return data as AdminOverviewResponse;
}

export async function fetchAdminHealth(): Promise<{
  checkedAt: string;
  services: HealthServiceItem[];
}> {
  const headers = await getAuthHeaders(false);
  const res = await fetch(`${ADMIN_ENDPOINT}?action=health`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    checkedAt?: string;
    services?: HealthServiceItem[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Sistem sağlığı kontrol edilemedi.');
  }
  return {
    checkedAt: data.checkedAt || new Date().toISOString(),
    services: Array.isArray(data.services) ? data.services : [],
  };
}

export async function saveSiteAnnouncement(input: {
  active: boolean;
  title: string;
  message: string;
  tone: SiteAnnouncement['tone'];
  linkUrl?: string;
  linkLabel?: string;
}): Promise<SiteAnnouncement> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'save_announcement', ...input }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    announcement?: SiteAnnouncement;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.announcement) {
    throw new Error(data.error || 'Duyuru kaydedilemedi.');
  }
  return data.announcement;
}

export async function sendAdminBroadcastPush(input: {
  title: string;
  body: string;
  url?: string;
}): Promise<{ totalSubscribers: number; sent: number; failed: number; removedExpired: number }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'send_broadcast_push', ...input }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    totalSubscribers?: number;
    sent?: number;
    failed?: number;
    removedExpired?: number;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Toplu bildirim gönderilemedi.');
  }
  return {
    totalSubscribers: data.totalSubscribers || 0,
    sent: data.sent || 0,
    failed: data.failed || 0,
    removedExpired: data.removedExpired || 0,
  };
}

export async function banCommunityUser(
  communityHash: string,
  username: string,
  reason: string
): Promise<void> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'ban_user', communityHash, username, reason }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Kullanıcı engellenemedi.');
  }
}

export async function unbanCommunityUser(communityHash: string): Promise<void> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'unban_user', communityHash }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Engel kaldırılamadı.');
  }
}

export async function toggleAdminPinPost(postId: string): Promise<boolean> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'pin_post', postId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    isPinned?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Sabitleme durumu değiştirilemedi.');
  }
  return Boolean(data.isPinned);
}

export async function adminDeletePost(postId: string): Promise<void> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'delete_post', postId }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Paylaşım silinemedi.');
  }
}

export async function adminDeleteComment(postId: string, commentId: string): Promise<void> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(ADMIN_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'delete_comment', postId, commentId }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Yorum silinemedi.');
  }
}
