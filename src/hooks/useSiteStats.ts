'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
  sendSiteStatsHeartbeat,
  sendSiteStatsLeave,
  type SiteStatsData,
} from '@/lib/site-stats';

type Listener = (data: SiteStatsData) => void;

const listeners = new Set<Listener>();
let latestStats: SiteStatsData | null = null;
let heartbeatTimer: number | null = null;
let visibilityBound = false;
let authUnsubscribe: (() => void) | null = null;
let inFlight = false;

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

async function pingStats(): Promise<void> {
  if (inFlight || typeof window === 'undefined') return;
  inFlight = true;
  try {
    const token = await getAccessToken();
    const res = await sendSiteStatsHeartbeat(token);
    if (res) {
      latestStats = res;
      listeners.forEach((fn) => fn(res));
    }
  } finally {
    inFlight = false;
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void pingStats();
  }
}

function handlePageHide() {
  sendSiteStatsLeave();
}

function startSharedLoop() {
  if (typeof window === 'undefined') return;
  if (heartbeatTimer === null) {
    void pingStats();
    heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void pingStats();
      }
    }, 40_000);
  }
  if (!visibilityBound) {
    visibilityBound = true;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
  }
  if (!authUnsubscribe && supabase) {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'SIGNED_OUT') {
        void pingStats();
      }
    });
    authUnsubscribe = () => data.subscription.unsubscribe();
  }
}

function stopSharedLoopIfIdle() {
  if (listeners.size > 0) return;
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (visibilityBound) {
    visibilityBound = false;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pagehide', handlePageHide);
  }
  if (authUnsubscribe) {
    authUnsubscribe();
    authUnsubscribe = null;
  }
}

export function useSiteStats(): SiteStatsData | null {
  const [stats, setStats] = useState<SiteStatsData | null>(() => latestStats);

  useEffect(() => {
    const listener: Listener = (next) => setStats(next);
    listeners.add(listener);
    startSharedLoop();

    return () => {
      listeners.delete(listener);
      stopSharedLoopIfIdle();
    };
  }, []);

  return stats;
}
