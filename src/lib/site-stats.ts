export interface SiteStatsData {
  activeNow: number;
  registeredCount: number;
  updatedAt: string;
}

export const SITE_STATS_ENDPOINT =
  'https://chartlog-admin-api-production.up.railway.app/nf/site-stats';

const SESSION_ID_KEY = 'chartlog_live_session_id_v1';

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(SESSION_ID_KEY, generated);
    return generated;
  } catch {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
}

export async function sendSiteStatsHeartbeat(
  accessToken?: string | null
): Promise<SiteStatsData | null> {
  const sessionId = getOrCreateSessionId();
  if (!sessionId) return null;

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const res = await fetch(SITE_STATS_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'heartbeat',
        sessionId,
      }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SiteStatsData> & { ok?: boolean };
    if (!data?.ok) return null;

    return {
      activeNow: Math.max(1, Number(data.activeNow || 1)),
      registeredCount: Math.max(0, Number(data.registeredCount || 0)),
      updatedAt: data.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function sendSiteStatsLeave(): void {
  const sessionId = getOrCreateSessionId();
  if (!sessionId || typeof window === 'undefined') return;
  try {
    void fetch(SITE_STATS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'leave',
        sessionId,
      }),
      keepalive: true,
    });
  } catch {
    // Ignore unload network errors
  }
}

export async function sendSiteStatsUnregister(accessToken?: string | null): Promise<void> {
  if (!accessToken) return;
  const sessionId = getOrCreateSessionId();
  try {
    await fetch(SITE_STATS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        action: 'unregister',
        sessionId,
      }),
    });
  } catch {
    // Ignore
  }
}
