import { supabase } from '@/lib/supabase/client';
import { isSupportedImageFile } from '@/lib/chart-vision';

export const AVATAR_ENDPOINT = 'https://chartlog-admin-api-production.up.railway.app/avatar';
const MAX_AVATAR_INPUT_BYTES = 15 * 1024 * 1024;
const AVATAR_SIZE_PX = 256;

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Fotoğraf okunamadı.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Fotoğraf formatı işlenemedi. Lütfen JPG veya PNG seçin.'));
    img.src = src;
  });
}

/**
 * Center-crops any uploaded photo into a crisp 256x256 square JPEG (~15-35 KB)
 * so profile photos load instantaneously on iPhone and desktop.
 */
export async function prepareAvatarDataUrl(file: File): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Yalnızca fotoğraf dosyaları (JPG, PNG, WEBP, HEIC) yükleyebilirsiniz.');
  }
  if (file.size > MAX_AVATAR_INPUT_BYTES) {
    throw new Error('Seçilen fotoğraf 15 MB sınırını aşıyor.');
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await loadImage(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Fotoğraf boyutları okunamadı.');
    }

    const side = Math.min(width, height);
    const sx = Math.floor((width - side) / 2);
    const sy = Math.floor((height - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE_PX;
    canvas.height = AVATAR_SIZE_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tarayıcı görsel işleme desteği bulunamadı.');

    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    if (!dataUrl.startsWith('data:image/')) {
      return await readAsDataUrl(file);
    }
    return dataUrl;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadProfileAvatar(file: File, isDemoMode = false): Promise<string> {
  const imageDataUrl = await prepareAvatarDataUrl(file);

  if (isDemoMode || !supabase) {
    return imageDataUrl;
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    throw new Error('Profil fotoğrafı yüklemek için tekrar giriş yapmalısın.');
  }

  const res = await fetch(AVATAR_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ imageDataUrl }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    avatarUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.avatarUrl) {
    throw new Error(data.error || 'Profil fotoğrafı sunucuya yüklenemedi.');
  }

  await supabase.auth.updateUser({
    data: { avatar_url: data.avatarUrl },
  });

  return data.avatarUrl;
}

export async function deleteProfileAvatar(isDemoMode = false): Promise<void> {
  if (isDemoMode || !supabase) return;

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (token) {
    await fetch(AVATAR_ENDPOINT, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  await supabase.auth.updateUser({
    data: { avatar_url: null },
  });
}
