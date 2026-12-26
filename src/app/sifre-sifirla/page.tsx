'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Button, FieldLabel } from '@/components/ui/Primitives';
import {
  sendPasswordReset,
  completePasswordReset,
  getAuthErrorMessage,
} from '@/lib/supabase/auth';
import { supabase } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export default function ResetPasswordPage() {
  const router = useRouter();
  const { backendReady, user } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState<'request' | 'update' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !supabase) return;

    const hash = window.location.hash || '';
    const search = window.location.search || '';
    const params = new URLSearchParams(search);
    const hasRecoverySignal =
      hash.includes('type=recovery') ||
      hash.includes('access_token=') ||
      params.get('recovery') === '1' ||
      params.get('type') === 'recovery';

    if (hasRecoverySignal) {
      supabase.auth.getSession().then(() => {
        setMode('update');
      });
    }

    const code = params.get('code');
    if (code) {
      supabase.auth
        .exchangeCodeForSession(code)
        .then(({ error: exErr }) => {
          if (!exErr) {
            setMode('update');
          }
        })
        .catch(() => {
          // Handled via normal auth state fallback
        });
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('update');
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Lütfen kayıtlı e-posta adresinizi girin.');
      return;
    }

    if (!backendReady) {
      setError('Supabase yapılandırması (.env.local) henüz tanımlanmamış.');
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
      toast.success('Sıfırlama bağlantısı gönderildi', 'E-posta kutunuzu kontrol edin.');
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setError(msg);
      toast.error('İşlem başarısız', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError('Yeni şifreniz en az 6 karakter olmalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Şifreler birbiriyle eşleşmiyor.');
      return;
    }

    setSubmitting(true);
    try {
      await completePasswordReset(newPassword);
      setMode('done');
      toast.success('Şifreniz güncellendi', 'Hesabınıza yönlendiriliyorsunuz.');
      setTimeout(() => {
        router.push('/dashboard');
      }, 1200);
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setError(msg);
      toast.error('Şifre güncellenemedi', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-7">
          <Link href="/">
            <Logo size="lg" />
          </Link>
        </div>

        <div className="surface-card rounded-2xl p-6 sm:p-8">
          {mode === 'done' ? (
            <div className="text-center py-4">
              <div className="h-12 w-12 rounded-full bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 mx-auto mb-4">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                Şifreniz başarıyla güncellendi
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                Artık yeni şifrenizle güvenle devam edebilirsiniz.
              </p>
              <Link href="/dashboard" className="block mt-6">
                <Button className="w-full">Ana Panele Git</Button>
              </Link>
            </div>
          ) : mode === 'update' ? (
            <>
              <div className="mb-6">
                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  Yeni şifre belirleyin
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {user?.email ? (
                    <>
                      <strong>{user.email}</strong> hesabı için yeni şifrenizi girin.
                    </>
                  ) : (
                    'Hesabınız için en az 6 karakterden oluşan yeni bir şifre belirleyin.'
                  )}
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
                  {error}
                </div>
              )}

              <form onSubmit={handleUpdateSubmit} className="space-y-4">
                <div>
                  <FieldLabel required>Yeni Şifre</FieldLabel>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="En az 6 karakter"
                      className="input-base pl-9 pr-10"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label="Şifreyi göster/gizle"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <FieldLabel required>Yeni Şifre (Tekrar)</FieldLabel>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Şifrenizi tekrar girin"
                      className="input-base pl-9"
                      required
                      minLength={6}
                    />
                  </div>
                </div>

                <Button type="submit" size="lg" loading={submitting} className="w-full">
                  Yeni Şifreyi Kaydet
                </Button>
              </form>
            </>
          ) : sent ? (
            <div className="text-center py-4">
              <div className="h-12 w-12 rounded-full bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 mx-auto mb-4">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                Sıfırlama bağlantısı gönderildi
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                <strong>{email}</strong> adresine şifre sıfırlama bağlantısı gönderdik. Spam /
                gereksiz klasörünü de kontrol etmeyi unutmayın.
              </p>
              <Link href="/giris" className="block mt-6">
                <Button className="w-full">Giriş Sayfasına Dön</Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  Şifrenizi sıfırlayın
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Kayıtlı e-posta adresinizi girin, size şifre sıfırlama bağlantısı gönderelim.
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
                  {error}
                </div>
              )}

              <form onSubmit={handleRequestSubmit} className="space-y-4">
                <div>
                  <FieldLabel required>E-posta Adresi</FieldLabel>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ornek@eposta.com"
                      className="input-base pl-9"
                      required
                    />
                  </div>
                </div>

                <Button type="submit" size="lg" loading={submitting} className="w-full">
                  Sıfırlama Bağlantısı Gönder
                </Button>
              </form>

              <Link
                href="/giris"
                className="mt-6 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Giriş ekranına dön
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
