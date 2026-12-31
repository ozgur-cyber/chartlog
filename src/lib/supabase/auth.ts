import type { User } from '@supabase/supabase-js';
import { supabase } from './client';
import { deleteAllUserScreenshots } from './storage';
import { sendSiteStatsUnregister } from '@/lib/site-stats';
import type { UserProfile } from '@/types';

interface ProfileRow {
  id: string;
  username: string;
  username_lower: string;
  email: string;
  default_account_id: string | null;
  created_at: string;
  updated_at: string;
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function validateUsernameFormat(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3) return 'Kullanıcı adı en az 3 karakter olmalıdır.';
  if (trimmed.length > 30) return 'Kullanıcı adı en fazla 30 karakter olabilir.';
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return 'Kullanıcı adı yalnızca harf, rakam, nokta (.), alt çizgi (_) ve tire (-) içerebilir.';
  }
  return null;
}

function mapProfileRow(row: ProfileRow, emailVerified?: boolean): UserProfile {
  return {
    uid: row.id,
    username: row.username,
    usernameLower: row.username_lower,
    email: row.email,
    emailVerified,
    defaultAccountId: row.default_account_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getSafeRedirectUrl(path: string): string | undefined {
  if (typeof window === 'undefined' || !window.location?.origin) return undefined;
  return `${window.location.origin}${path}`;
}

export function getAuthErrorMessage(error: unknown): string {
  const errObj = error as { code?: string; message?: string; status?: number } | null;
  const code = (errObj?.code || '').toLowerCase();
  const rawMessage = (errObj?.message || (error instanceof Error ? error.message : '') || '').trim();
  const msgLower = rawMessage.toLowerCase();

  // Postgres error codes
  if (code === '23505' || msgLower.includes('duplicate key') || msgLower.includes('username_lower')) {
    return 'Bu kullanıcı adı zaten kullanımda. Lütfen farklı bir kullanıcı adı seçin.';
  }
  if (code === '23514') {
    return 'Girilen bilgiler doğrulama kurallarına uymuyor. Lütfen alanları kontrol edin.';
  }
  if (code === '42501') {
    return 'Bu işlem için yetkiniz bulunmuyor. Lütfen yeniden giriş yapın.';
  }

  // Supabase Auth error codes & messages
  if (
    code === 'invalid_credentials' ||
    msgLower.includes('invalid login credentials') ||
    msgLower.includes('invalid email or password')
  ) {
    return 'E-posta adresi veya şifre hatalı.';
  }
  if (code === 'email_not_confirmed' || msgLower.includes('email not confirmed')) {
    return 'E-posta adresiniz henüz doğrulanmamış. Lütfen gelen kutunuzdaki onay bağlantısına tıklayın.';
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    msgLower.includes('user already registered') ||
    msgLower.includes('already been registered')
  ) {
    return 'Bu e-posta adresi zaten başka bir hesapla kayıtlı.';
  }
  if (code === 'weak_password' || msgLower.includes('password should be at least')) {
    return 'Şifreniz çok zayıf. En az 6 karakterden oluşan güçlü bir şifre belirleyin.';
  }
  if (code === 'same_password' || msgLower.includes('new password should be different')) {
    return 'Yeni şifreniz mevcut şifrenizden farklı olmalıdır.';
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    errObj?.status === 429 ||
    msgLower.includes('rate limit') ||
    msgLower.includes('for security purposes, you can only request this after')
  ) {
    return 'Çok fazla istek gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin.';
  }
  if (
    code === 'email_address_invalid' ||
    code === 'validation_failed' && msgLower.includes('email')
  ) {
    return 'Lütfen geçerli bir e-posta adresi girin.';
  }
  if (code === 'signup_disabled' || msgLower.includes('signups not allowed')) {
    return 'Yeni üye kaydı şu anda kapalı.';
  }
  if (msgLower.includes('database error saving new user')) {
    return 'Hesap oluşturulurken kullanıcı adı çakışması veya veritabanı hatası oluştu. Farklı bir kullanıcı adı ile tekrar deneyin.';
  }
  if (msgLower.includes('failed to fetch') || msgLower.includes('networkerror')) {
    return 'Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.';
  }

  if (rawMessage) return rawMessage;
  return 'Beklenmeyen bir kimlik doğrulama hatası oluştu.';
}

export async function checkUsernameAvailable(username: string): Promise<boolean> {
  if (!supabase) return true;
  const trimmed = username.trim();
  if (validateUsernameFormat(trimmed) !== null) return false;

  const { data, error } = await supabase.rpc('chartlog_is_username_available', {
    p_username: trimmed,
  });

  if (error) {
    throw error;
  }
  return Boolean(data);
}

export async function getUserProfile(
  uid: string,
  emailVerified?: boolean
): Promise<UserProfile | null> {
  if (!supabase || !uid) return null;

  const { data, error } = await supabase
    .from('chartlog_profiles')
    .select('*')
    .eq('id', uid)
    .maybeSingle<ProfileRow>();

  if (error) {
    throw error;
  }
  if (!data) return null;
  return mapProfileRow(data, emailVerified);
}

export async function ensureUserProfile(
  username?: string | null,
  emailVerified?: boolean
): Promise<UserProfile | null> {
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('chartlog_ensure_user_setup', {
    p_username: username?.trim() || null,
  });

  if (error) {
    throw error;
  }
  if (!data) return null;
  return mapProfileRow(data as ProfileRow, emailVerified);
}

export async function registerWithEmail(params: {
  username: string;
  email: string;
  password: string;
}): Promise<{ user: User; profile: UserProfile; needsEmailConfirmation: boolean }> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış. Lütfen .env.local dosyasını kontrol edin.');
  }

  const formatError = validateUsernameFormat(params.username);
  if (formatError) throw new Error(formatError);

  const usernameTrimmed = params.username.trim();
  const usernameLower = normalizeUsername(usernameTrimmed);
  const emailTrimmed = params.email.trim();

  const available = await checkUsernameAvailable(usernameTrimmed);
  if (!available) {
    throw new Error('Bu kullanıcı adı zaten alınmış. Lütfen farklı bir kullanıcı adı seçin.');
  }

  const { data, error } = await supabase.auth.signUp({
    email: emailTrimmed,
    password: params.password,
    options: {
      data: {
        username: usernameTrimmed,
        app: 'chartlog',
      },
      emailRedirectTo: getSafeRedirectUrl('/giris'),
    },
  });

  if (error) {
    throw error;
  }

  const user = data.user;
  if (!user) {
    throw new Error('Kullanıcı hesabı oluşturulamadı. Lütfen tekrar deneyin.');
  }

  // Supabase returns an empty identities array if email is already registered (anti-enumeration)
  if (Array.isArray(user.identities) && user.identities.length === 0) {
    throw new Error('Bu e-posta adresi zaten başka bir hesapla kayıtlı.');
  }

  const emailVerified = Boolean(user.email_confirmed_at);
  const now = new Date().toISOString();

  if (!data.session) {
    // Email confirmation is enabled on the Supabase project
    const pendingProfile: UserProfile = {
      uid: user.id,
      username: usernameTrimmed,
      usernameLower,
      email: emailTrimmed,
      emailVerified: false,
      defaultAccountId: null,
      createdAt: user.created_at || now,
      updatedAt: now,
    };
    return { user, profile: pendingProfile, needsEmailConfirmation: true };
  }

  // Immediate session established: ensure seeded profile & default account/tags exist
  let profile = await getUserProfile(user.id, emailVerified);
  if (!profile) {
    profile = await ensureUserProfile(usernameTrimmed, emailVerified);
  }
  if (!profile) {
    throw new Error('Kullanıcı profili oluşturulamadı. Lütfen tekrar deneyin.');
  }

  return { user, profile, needsEmailConfirmation: false };
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    throw error || new Error('Giriş yapılamadı.');
  }

  const emailVerified = Boolean(data.user.email_confirmed_at);
  const existingProfile = await getUserProfile(data.user.id, emailVerified);
  if (!existingProfile) {
    const metaUsername =
      typeof data.user.user_metadata?.username === 'string'
        ? data.user.user_metadata.username
        : undefined;
    await ensureUserProfile(metaUsername, emailVerified);
  }

  return data.user;
}

export async function logoutCurrentUser(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getSafeRedirectUrl('/sifre-sifirla/'),
  });
  if (error) throw error;
}

export async function completePasswordReset(newPassword: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) throw error;
}

export async function resendVerification(email?: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }

  let targetEmail = email?.trim();
  if (!targetEmail) {
    const { data } = await supabase.auth.getUser();
    targetEmail = data.user?.email || undefined;
  }

  if (!targetEmail) {
    throw new Error('Aktif kullanıcı e-posta adresi bulunamadı.');
  }

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: targetEmail,
    options: {
      emailRedirectTo: getSafeRedirectUrl('/giris/'),
    },
  });

  if (error) throw error;
}

export async function changeUsername(
  uid: string,
  oldUsernameLower: string,
  newUsername: string
): Promise<UserProfile> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }

  const formatErr = validateUsernameFormat(newUsername);
  if (formatErr) throw new Error(formatErr);

  const trimmed = newUsername.trim();
  const newLower = normalizeUsername(trimmed);

  if (newLower !== oldUsernameLower) {
    const available = await checkUsernameAvailable(trimmed);
    if (!available) {
      throw new Error('Bu kullanıcı adı zaten kullanımda.');
    }
  }

  const { data, error } = await supabase
    .from('chartlog_profiles')
    .update({
      username: trimmed,
      username_lower: newLower,
    })
    .eq('id', uid)
    .select('*')
    .single<ProfileRow>();

  if (error || !data) {
    throw error || new Error('Profil güncellenemedi.');
  }

  try {
    await supabase.auth.updateUser({
      data: { username: trimmed },
    });
  } catch {
    // Profile table is the source of truth
  }

  return mapProfileRow(data);
}

export async function changeUserPassword(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }
  if (!email) {
    throw new Error('Aktif kullanıcı oturumu bulunamadı.');
  }

  // Re-verify current password before allowing password update
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password: currentPassword,
  });
  if (verifyError) {
    throw new Error('Mevcut şifreniz hatalı.');
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (updateError) {
    throw updateError;
  }
}

export async function deleteAccountCompletely(
  uid: string,
  email: string,
  currentPassword: string
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase yapılandırılmamış.');
  }
  if (!uid || !email) {
    throw new Error('Aktif kullanıcı oturumu bulunamadı.');
  }

  // 1. Re-verify credentials
  const { data: verifyData, error: verifyError } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password: currentPassword,
  });
  if (verifyError) {
    throw new Error('Mevcut şifreniz hatalı.');
  }

  // 2. Clean up all private screenshots in Storage & unregister from member stats
  await Promise.all([
    deleteAllUserScreenshots(uid),
    sendSiteStatsUnregister(verifyData.session?.access_token),
  ]);

  // 3. Delete all ChartLog tables + auth.users via SECURITY DEFINER RPC
  const { error: rpcError } = await supabase.rpc('chartlog_delete_my_account');
  if (rpcError) {
    throw rpcError;
  }

  // 4. Clear local session
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // User is already deleted on the server
  }
}
