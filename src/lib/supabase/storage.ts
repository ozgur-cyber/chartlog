import { supabase, SUPABASE_SCREENSHOT_BUCKET } from './client';
import { isSupportedImageFile, prepareChartImage } from '@/lib/chart-vision';

const MAX_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB pre-compression
const DEFAULT_SIGNED_URL_TTL = 3600; // 1 hour

export function validateScreenshotFile(file: File): string | null {
  if (!isSupportedImageFile(file)) {
    return 'Yalnızca fotoğraf dosyaları (PNG, JPG, WEBP, GIF, HEIC) yükleyebilirsiniz.';
  }
  if (file.size > MAX_SIZE_BYTES) {
    return 'Görsel boyutu en fazla 20 MB olabilir.';
  }
  return null;
}

export async function createScreenshotSignedUrl(
  path: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL
): Promise<string | null> {
  if (!supabase || !path || path.startsWith('demo/')) return null;
  const { data, error } = await supabase.storage
    .from(SUPABASE_SCREENSHOT_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function createScreenshotSignedUrls(
  paths: string[],
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  if (!supabase) return result;

  const uniquePaths = Array.from(
    new Set(paths.filter((p): p is string => Boolean(p && !p.startsWith('demo/'))))
  );
  if (uniquePaths.length === 0) return result;

  const { data, error } = await supabase.storage
    .from(SUPABASE_SCREENSHOT_BUCKET)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) return result;

  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) {
      result[item.path] = item.signedUrl;
    }
  }
  return result;
}

export async function uploadTradeScreenshot(
  uid: string,
  file: File,
  isDemoMode = false
): Promise<{ url: string; path: string }> {
  const validationError = validateScreenshotFile(file);
  if (validationError) throw new Error(validationError);

  const prepared = await prepareChartImage(file);
  const uploadFile = prepared.normalizedFile;

  if (isDemoMode || !supabase) {
    return { url: prepared.dataUrl, path: `demo/${Date.now()}-${uploadFile.name}` };
  }

  const sanitizedName =
    uploadFile.name
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.{2,}/g, '.')
      .slice(0, 120) || 'screenshot.jpg';
  const path = `users/${uid}/trades/${Date.now()}-${sanitizedName}`;

  const { error: uploadError } = await supabase.storage
    .from(SUPABASE_SCREENSHOT_BUCKET)
    .upload(path, uploadFile, {
      contentType: prepared.mimeType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Görsel yüklenirken bir hata oluştu.');
  }

  const signedUrl = await createScreenshotSignedUrl(path, DEFAULT_SIGNED_URL_TTL);
  if (!signedUrl) {
    throw new Error('Görsel yüklendi ancak güvenli önizleme bağlantısı oluşturulamadı.');
  }

  return { url: signedUrl, path };
}

export async function deleteTradeScreenshot(
  path: string | null | undefined,
  isDemoMode = false
): Promise<void> {
  if (!path || isDemoMode || path.startsWith('demo/') || !supabase) return;
  try {
    await supabase.storage.from(SUPABASE_SCREENSHOT_BUCKET).remove([path]);
  } catch {
    // Ignore if already deleted or missing
  }
}

export async function deleteAllUserScreenshots(uid: string): Promise<void> {
  if (!supabase || !uid) return;
  const folder = `users/${uid}/trades`;

  try {
    for (let page = 0; page < 50; page++) {
      const { data: files, error } = await supabase.storage
        .from(SUPABASE_SCREENSHOT_BUCKET)
        .list(folder, { limit: 100 });

      if (error || !files || files.length === 0) {
        break;
      }

      const paths = files
        .filter((f) => Boolean(f.name))
        .map((f) => `${folder}/${f.name}`);

      if (paths.length === 0) {
        break;
      }

      const { error: removeError } = await supabase.storage
        .from(SUPABASE_SCREENSHOT_BUCKET)
        .remove(paths);

      if (removeError || files.length < 100) {
        break;
      }
    }
  } catch {
    // Best-effort cleanup before account deletion
  }
}
