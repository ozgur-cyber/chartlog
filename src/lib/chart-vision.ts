import { supabase } from '@/lib/supabase/client';
import type { CommunityTimeframe } from '@/lib/community';
import type { MarketType, TradeDirection, TradeStatus } from '@/types';

const ANALYZE_CHART_ENDPOINT =
  'https://chartlog-admin-api-production.up.railway.app/nf/analyze-chart';
const COMMUNITY_IMAGE_ENDPOINT =
  'https://chartlog-admin-api-production.up.railway.app/nf/community-image';

export interface PreparedChartImage {
  normalizedFile: File;
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export interface ChartVisionAnalysis {
  platform: 'tradingview' | 'metatrader5' | 'other';
  symbol: string | null;
  market: MarketType | null;
  direction: TradeDirection | 'neutral' | null;
  status: TradeStatus | null;
  timeframe: CommunityTimeframe | null;
  entryPrice: number | null;
  exitPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  quantity: number | null;
  commission: number | null;
  netPnl: number | null;
  confidence: 'high' | 'medium' | 'low';
  notes: string;
  warnings: string[];
  modelUsed: string;
}

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|heic|heif|bmp|avif)$/i;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (IMAGE_EXT_REGEX.test(file.name)) return true;
  return false;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToParts(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) {
    return { mimeType: 'image/jpeg', base64: dataUrl };
  }
  return {
    mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
    base64: match[2],
  };
}

/**
 * Normalizes any iPhone/desktop chart screenshot (including HEIC/PNG/JPG/WEBP)
 * into a crisp, high-readability JPEG/PNG (max 1600px) so tiny price digits
 * remain razor-sharp while keeping upload fast on mobile networks.
 */
export async function prepareChartImage(file: File): Promise<PreparedChartImage> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Lütfen geçerli bir grafik fotoğrafı seçin (PNG, JPG, WEBP veya iPhone HEIC).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Fotoğraf boyutu çok büyük (maks. 20 MB).');
  }

  // Try canvas normalization so HEIC/huge screenshots become crisp standard JPEG
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image decode error'));
          el.src = objectUrl;
        });

        const maxDim = 1600;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          // Use crisp JPEG (0.92 keeps chart price labels sharp & compact)
          const outputMime = file.type === 'image/png' && file.size < 1.2 * 1024 * 1024
            ? 'image/png'
            : 'image/jpeg';
          const dataUrl =
            outputMime === 'image/png'
              ? canvas.toDataURL('image/png')
              : canvas.toDataURL('image/jpeg', 0.92);

          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), outputMime, 0.92)
          );

          const ext = outputMime === 'image/png' ? 'png' : 'jpg';
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'chart';
          const normalizedFile = blob
            ? new File([blob], `${baseName}.${ext}`, { type: outputMime })
            : file;

          const { mimeType, base64 } = dataUrlToParts(dataUrl);
          return { normalizedFile, dataUrl, base64, mimeType };
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Fallback to raw FileReader below
    }
  }

  const dataUrl = await readFileAsDataUrl(file);
  const { mimeType, base64 } = dataUrlToParts(dataUrl);
  return {
    normalizedFile: file,
    dataUrl,
    base64,
    mimeType,
  };
}

export async function analyzeChartScreenshot(
  prepared: PreparedChartImage,
  context: 'trade' | 'community'
): Promise<ChartVisionAnalysis> {
  const res = await fetch(ANALYZE_CHART_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: prepared.base64,
      mimeType: prepared.mimeType,
      context,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    analysis?: ChartVisionAnalysis;
    error?: string;
  };

  if (!res.ok || !data.ok || !data.analysis) {
    throw new Error(
      data.error || 'Grafik fotoğrafından sayılar okunamadı. Lütfen daha net bir ekran görüntüsü deneyin.'
    );
  }

  return data.analysis;
}

export async function uploadCommunityChartImage(
  prepared: PreparedChartImage
): Promise<{ imageId: string; imageUrl: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      headers.Authorization = `Bearer ${data.session.access_token}`;
    }
  }

  const res = await fetch(COMMUNITY_IMAGE_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageBase64: prepared.base64,
      mimeType: prepared.mimeType,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    imageId?: string;
    imageUrl?: string;
    error?: string;
  };

  if (!res.ok || !data.ok || !data.imageUrl || !data.imageId) {
    throw new Error(data.error || 'Grafik fotoğrafı yüklenemedi.');
  }

  return { imageId: data.imageId, imageUrl: data.imageUrl };
}

export function formatAnalysisChips(a: ChartVisionAnalysis): string[] {
  const chips: string[] = [];
  if (a.symbol) chips.push(`Sembol: ${a.symbol}`);
  if (a.timeframe) chips.push(`TF: ${a.timeframe}`);
  if (a.direction) {
    chips.push(
      `Yön: ${a.direction === 'long' ? 'LONG' : a.direction === 'short' ? 'SHORT' : 'NÖTR'}`
    );
  }
  if (a.entryPrice !== null) chips.push(`Giriş: ${a.entryPrice}`);
  if (a.exitPrice !== null) chips.push(`Çıkış: ${a.exitPrice}`);
  if (a.stopLoss !== null) chips.push(`SL: ${a.stopLoss}`);
  if (a.takeProfit !== null) chips.push(`TP: ${a.takeProfit}`);
  if (a.quantity !== null) chips.push(`Lot: ${a.quantity}`);
  if (a.commission !== null && a.commission > 0) chips.push(`Komisyon: $${a.commission}`);
  if (a.netPnl !== null) chips.push(`K/Z: ${a.netPnl >= 0 ? '+' : ''}$${a.netPnl}`);
  return chips;
}
