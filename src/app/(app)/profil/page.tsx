'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AtSign,
  Lock,
  ShieldAlert,
  CheckCircle2,
  Mail,
  Trash2,
  UserCog,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getAuthErrorMessage, validateUsernameFormat } from '@/lib/supabase/auth';
import { Badge, Button, Card, FieldLabel } from '@/components/ui/Primitives';
import { formatDateTR } from '@/lib/format';

export default function ProfilePage() {
  const router = useRouter();
  const {
    profile,
    isDemoMode,
    emailVerified,
    updateUsername,
    updatePassword,
    deleteAccount,
    sendVerification,
    refreshProfile,
  } = useAuth();
  const toast = useToast();

  // Username form
  const [newUsername, setNewUsername] = useState(profile?.username || '');
  const [savingUsername, setSavingUsername] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete account form
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  if (!profile) return null;

  const handleUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateUsernameFormat(newUsername);
    if (err) {
      toast.error('Geçersiz kullanıcı adı', err);
      return;
    }
    if (newUsername.trim() === profile.username) {
      toast.info('Değişiklik yapılmadı');
      return;
    }
    setSavingUsername(true);
    try {
      await updateUsername(newUsername);
      toast.success('Kullanıcı adı güncellendi', `Yeni kullanıcı adınız: @${newUsername.trim()}`);
    } catch (e2) {
      toast.error('Güncelleme başarısız', getAuthErrorMessage(e2));
    } finally {
      setSavingUsername(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      toast.info('Demo Modu', 'Şifre güncelleme yalnızca gerçek hesaplarda çalışır.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Zayıf şifre', 'Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('Şifreler eşleşmiyor', 'Yeni şifre tekrarı aynı olmalıdır.');
      return;
    }
    setSavingPassword(true);
    try {
      await updatePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      toast.success('Şifreniz güncellendi');
    } catch (e2) {
      toast.error('Şifre değiştirilemedi', getAuthErrorMessage(e2));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'HESABIMI SIL') {
      toast.error('Onay metni hatalı', 'Devam etmek için kutuya tam olarak "HESABIMI SIL" yazın.');
      return;
    }
    if (!isDemoMode && !deletePassword) {
      toast.error('Mevcut şifre gerekli', 'Güvenliğiniz için mevcut şifrenizi girin.');
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(deletePassword);
      toast.info('Hesabınız kalıcı olarak silindi');
      router.replace('/');
    } catch (e2) {
      toast.error('Hesap silinemedi', getAuthErrorMessage(e2));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <UserCog className="h-5 w-5 text-emerald-500" />
          Profil ve Hesap Güvenliği
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Kullanıcı adınızı, şifrenizi ve hesap güvenlik ayarlarınızı buradan yönetin.
        </p>
      </div>

      {/* Account Overview Card */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-base font-bold text-emerald-500 uppercase">
              {profile.username.slice(0, 2)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-base font-bold">@{profile.username}</p>
                {isDemoMode ? (
                  <Badge variant="warning">Demo Oturumu</Badge>
                ) : emailVerified ? (
                  <Badge variant="profit">
                    <CheckCircle2 className="h-3 w-3" />
                    Doğrulanmış E-posta
                  </Badge>
                ) : (
                  <Badge variant="warning">Doğrulama Bekliyor</Badge>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5">
                <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {profile.email} · Katılım: {formatDateTR(profile.createdAt)}
              </p>
            </div>
          </div>

          {!isDemoMode && !emailVerified && (
            <div className="flex items-center gap-2">
              <Button size="xs" variant="secondary" onClick={refreshProfile}>
                Durumu Kontrol Et
              </Button>
              <Button
                size="xs"
                onClick={async () => {
                  try {
                    await sendVerification();
                    toast.success('Doğrulama e-postası gönderildi');
                  } catch {
                    toast.error('E-posta gönderilemedi');
                  }
                }}
              >
                Doğrulama Gönder
              </Button>
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Username Update */}
        <Card>
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-1">
            <AtSign className="h-4 w-4 text-emerald-500" />
            Kullanıcı Adı Güncelle
          </h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Kullanıcı adınız tüm sistemde benzersizdir ve Supabase veritabanı üzerinden kontrol edilir.
          </p>

          <form onSubmit={handleUsernameSubmit} className="space-y-4">
            <div>
              <FieldLabel required hint="3-30 karakter">
                Yeni Kullanıcı Adı
              </FieldLabel>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="input-base"
                required
              />
            </div>
            <Button type="submit" size="sm" loading={savingUsername}>
              Kullanıcı Adını Kaydet
            </Button>
          </form>
        </Card>

        {/* Password Update */}
        <Card>
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-1">
            <Lock className="h-4 w-4 text-sky-400" />
            Şifre Güncelle
          </h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Hesabınızı güvende tutmak için güçlü ve benzersiz bir şifre belirleyin.
          </p>

          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div>
              <FieldLabel required>Mevcut Şifre</FieldLabel>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="input-base"
                disabled={isDemoMode}
                required={!isDemoMode}
              />
            </div>
            <div>
              <FieldLabel required hint="En az 6 karakter">
                Yeni Şifre
              </FieldLabel>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="input-base"
                disabled={isDemoMode}
                required={!isDemoMode}
              />
            </div>
            <div>
              <FieldLabel required>Yeni Şifre (Tekrar)</FieldLabel>
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="••••••••"
                className="input-base"
                disabled={isDemoMode}
                required={!isDemoMode}
              />
            </div>
            <Button type="submit" size="sm" loading={savingPassword} disabled={isDemoMode}>
              Şifreyi Güncelle
            </Button>
          </form>
        </Card>
      </div>

      {/* Danger Zone: Account Deletion */}
      <Card className="border-rose-500/25">
        <h2 className="text-sm font-semibold text-rose-400 flex items-center gap-2 mb-1">
          <ShieldAlert className="h-4 w-4" />
          Tehlikeli Bölge — Hesabı Kalıcı Olarak Sil
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mb-4 leading-relaxed">
          Bu işlem geri alınamaz. Hesabınızla birlikte tüm portföyleriniz, işlem kayıtlarınız,
          Playbook kurallarınız ve özel etiketleriniz kalıcı olarak silinir.
        </p>

        <form onSubmit={handleDeleteAccount} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          {!isDemoMode && (
            <div>
              <FieldLabel required>Mevcut Şifreniz</FieldLabel>
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="••••••••"
                className="input-base"
                required
              />
            </div>
          )}
          <div>
            <FieldLabel required hint='Onay için "HESABIMI SIL" yazın'>
              Onay Metni
            </FieldLabel>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="HESABIMI SIL"
              className="input-base font-num"
              required
            />
          </div>
          <div>
            <Button type="submit" variant="danger" size="md" loading={deleting} className="w-full">
              <Trash2 className="h-4 w-4" />
              Hesabımı Kalıcı Olarak Sil
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
