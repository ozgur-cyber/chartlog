import { supabase } from '@/lib/supabase/client';
import type { TradeBias } from '@/types';

export type TraderMood = 'focused' | 'calm' | 'tired' | 'rushed' | 'stressed';

export interface WatchlistEntry {
  id: string;
  symbol: string;
  bias: TradeBias;
  keyLevels: string;
}

export interface DailyPlan {
  dateKey: string; // YYYY-MM-DD (local date)
  checkedIds: string[];
  marketBias: TradeBias;
  mood: TraderMood;
  maxDailyLossUsd: number;
  dailyProfitTargetUsd: number;
  maxTradesPerDay: number;
  watchlist: WatchlistEntry[];
  morningNote: string;
  eodBestDecision: string;
  eodBiggestMistake: string;
  eodLesson: string;
  eodRating: number; // 0 = unset, 1-5
  updatedAt: string;
}

export const PREMARKET_CHECKLIST: Array<{ id: string; label: string; hint: string }> = [
  {
    id: 'econ-news',
    label: 'Ekonomik takvim & kırmızı klasör USD haberleri kontrol edildi',
    hint: 'Haber saatlerinden 15 dk önce/sonra yüksek spread riskini işaretle.',
  },
  {
    id: 'sessions',
    label: 'Aktif piyasa seansı ve çakışma saatleri belirlendi',
    hint: 'Londra–New York çakışması en yüksek likidite penceresidir.',
  },
  {
    id: 'htf-levels',
    label: 'Üst zaman dilimi (4H/1D) destek, direnç ve likidite bölgeleri çizildi',
    hint: 'Fiyat ana bölgeye gelmeden erken giriş yapma.',
  },
  {
    id: 'risk-cap',
    label: 'Günlük maksimum zarar (USD) ve işlem adedi limiti belirlendi',
    hint: 'Günlük zarar limitine ulaşılırsa ekranı kapat.',
  },
  {
    id: 'mental-check',
    label: 'Zihinsel durum & odak seviyesi işlem açmaya uygun',
    hint: 'Yorgun, aceleci veya stresliysen pozisyon boyutunu düşür ya da izlemede kal.',
  },
  {
    id: 'no-fomo',
    label: 'Plan dışı FOMO ve intikam işlemi açmayacağımı onaylıyorum',
    hint: 'Kaçan fırsat yeni bir fırsat doğurur; sermayeyi korumak birincil kuraldır.',
  },
];

export const MOOD_OPTIONS: Array<{ id: TraderMood; label: string; emoji: string; tone: string }> = [
  { id: 'focused', label: 'Odaklı', emoji: '🎯', tone: 'text-emerald-500 border-emerald-500/35 bg-emerald-500/12' },
  { id: 'calm', label: 'Sakin', emoji: '🧘', tone: 'text-sky-400 border-sky-500/35 bg-sky-500/12' },
  { id: 'tired', label: 'Yorgun', emoji: '😴', tone: 'text-amber-400 border-amber-500/35 bg-amber-500/12' },
  { id: 'rushed', label: 'Aceleci', emoji: '⚡', tone: 'text-orange-400 border-orange-500/35 bg-orange-500/12' },
  { id: 'stressed', label: 'Stresli', emoji: '🔥', tone: 'text-rose-400 border-rose-500/35 bg-rose-500/12' },
];

export const DAILY_PLAN_ENDPOINT =
  'https://chartlog-journal.netlify.app/.netlify/functions/daily-plan';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createEmptyDailyPlan(dateKey: string): DailyPlan {
  return {
    dateKey,
    checkedIds: [],
    marketBias: 'neutral',
    mood: 'focused',
    maxDailyLossUsd: 200,
    dailyProfitTargetUsd: 400,
    maxTradesPerDay: 3,
    watchlist: [],
    morningNote: '',
    eodBestDecision: '',
    eodBiggestMistake: '',
    eodLesson: '',
    eodRating: 0,
    updatedAt: new Date().toISOString(),
  };
}

function getStorageKey(uid: string): string {
  return `chartlog_daily_plans_v1_${uid || 'demo'}`;
}

export function loadLocalDailyPlans(uid: string): Record<string, DailyPlan> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DailyPlan>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalDailyPlans(uid: string, plans: Record<string, DailyPlan>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(plans));
  } catch {
    // Ignore storage quota errors
  }
}

async function getSupabaseToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

export async function fetchCloudDailyPlans(): Promise<Record<string, DailyPlan> | null> {
  const token = await getSupabaseToken();
  if (!token) return null;
  try {
    const res = await fetch(DAILY_PLAN_ENDPOINT, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; plans?: Record<string, DailyPlan> };
    return data?.ok && data.plans ? data.plans : null;
  } catch {
    return null;
  }
}

export async function saveCloudDailyPlan(dateKey: string, plan: DailyPlan): Promise<boolean> {
  const token = await getSupabaseToken();
  if (!token) return false;
  try {
    const res = await fetch(DAILY_PLAN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ dateKey, plan }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
