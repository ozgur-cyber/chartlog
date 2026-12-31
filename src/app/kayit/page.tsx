'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Button, FieldLabel } from '@/components/ui/Primitives';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  checkUsernameAvailable,
  getAuthErrorMessage,
  resendVerification,
  validateUsernameFormat,
} from '@/lib/supabase/auth';

export default function RegisterPage() {
  const router = useRouter();
  const { register, profile, isDemoMode, enterDemoMode, backendReady } = useAuth();
  const toast = useToast();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const [usernameCheck, setUsernameCheck] = useState<{
    value: string;
    status: 'available' | 'taken' | 'error';
  } | null>(null);

  useEffect(() => {
    if (profile && !isDemoMode) router.replace('/dashboard');
  }, [profile, isDemoMode, router]);

  const trimmedUsername = username.trim();
  const usernameFormatErr = trimmedUsername ? validateUsernameFormat(trimmedUsername) : null;

  // Debounced live username uniqueness check via Supabase RPC
  useEffect(() => {
    if (!trimmedUsername || usernameFormatErr || !backendReady) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const available = await checkUsernameAvailable(trimmedUsername);
        if (!cancelled) {
          setUsernameCheck({
            value: trimmedUsername,
            status: available ? 'available' : 'taken',
          });
        }
      } catch {
        if (!cancelled) {
          setUsernameCheck({ value: trimmedUsername, status: 'error' });
        }
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedUsername, usernameFormatErr, backendReady]);

  let usernameStatus: 'idle' | 'checking' | 'available' | 'taken' | 'invalid' = 'idle';
  let usernameMessage = '';
  if (!trimmedUsername) {
    usernameStatus = 'idle';
    usernameMessage = '';
  } else if (usernameFormatErr) {
    usernameStatus = 'invalid';
    usernameMessage = usernameFormatErr;
  } else if (!backendReady) {
    usernameStatus = 'available';
    usernameMessage = 'Kullanıcı adı formatı geçerli.';
  } else if (usernameCheck?.value === trimmedUsername) {
    if (usernameCheck.status === 'available') {
      usernameStatus = 'available';
      usernameMessage = 'Bu kullanıcı adı müsait.';
    } else if (usernameCheck.status === 'taken') {
      usernameStatus = 'taken';
      usernameMessage = 'Bu kullanıcı adı zaten alınmış.';
    } else {
      usernameStatus = 'idle';
      usernameMessage = '';
    }
  } else {
    usernameStatus = 'checking';
    usernameMessage = '';
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const formatErr = validateUsernameFormat(username);
    if (formatErr) {
      setFormError(formatErr);
      return;
    }
    if (usernameStatus === 'taken') {
      setFormError('Bu kullanıcı adı zaten alınmış. Lütfen başka bir kullanıcı adı seçin.');
      return;
    }
    if (password.length < 6) {
      setFormError('Şifre en az 6 karakter uzunluğunda olmalıdır.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Girdiğiniz şifreler birbiriyle eşleşmiyor.');
      return;
    }
    if (!backendReady) {
      setFormError(
        'Supabase yapılandırması (.env.local) henüz eklenmemiş. Kurulumdan önce uygulamayı incelemek için Demo Modunu açabilirsiniz.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const { needsEmailConfirmation } = await register({ username, email, password });
      if (needsEmailConfirmation) {
        setConfirmationEmail(email.trim());
        toast.success(
          'Hesabınız oluşturuldu!',
          'Devam etmek için e-posta adresinize gönderilen doğrulama bağlantısına tıklayın.'
        );
      } else {
        toast.success(
          'Hesabınız oluşturuldu!',
          'Varsayılan portföyünüz ve etiketleriniz hazırlandı. Panele yönlendiriliyorsunuz.'
        );
        router.push('/dashboard');
      }
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setFormError(msg);
      toast.error('Kayıt başarısız', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!confirmationEmail) return;
    setResending(true);
    try {
      await resendVerification(confirmationEmail);
      toast.success('Doğrulama e-postası tekrar gönderildi', 'Gelen kutunuzu ve spam klasörünü kontrol edin.');
    } catch (err) {
      toast.error('E-posta gönderilemedi', getAuthErrorMessage(err));
    } finally {
      setResending(false);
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
          {confirmationEmail ? (
            <div className="text-center py-3">
              <div className="h-12 w-12 rounded-full bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500 mx-auto mb-4">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                E-posta doğrulaması gerekiyor
              </h1>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                <strong>{confirmationEmail}</strong> adresine doğrulama bağlantısı gönderdik.
                Hesabınızı aktifleştirmek için e-postanızdaki bağlantıya tıklayın, ardından giriş yapın.
              </p>
              <div className="mt-6 space-y-2.5">
                <Link href="/giris" className="block">
                  <Button size="lg" className="w-full">
                    Giriş Sayfasına Git
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={resending}
                  onClick={handleResendConfirmation}
                  className="w-full"
                >
                  Doğrulama E-postasını Tekrar Gönder
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  Ücretsiz ChartLog hesabı oluşturun
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Tüm özellikler ücretsiz. İşlemlerinizi profesyonelce takip etmeye hemen başlayın.
                </p>
              </div>

              {formError && (
                <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <FieldLabel required hint="Benzersiz (3-30 karakter)">
                    Kullanıcı Adı
                  </FieldLabel>
                  <div className="relative">
                    <AtSign className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="trader_ahmet"
                      className="input-base pl-9 pr-9"
                      required
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      {usernameStatus === 'checking' && (
                        <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />
                      )}
                      {usernameStatus === 'available' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                      {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                        <XCircle className="h-4 w-4 text-rose-500" />
                      )}
                    </div>
                  </div>
                  {usernameMessage && (
                    <p
                      className={`text-[11px] mt-1 ${
                        usernameStatus === 'available' ? 'text-emerald-500' : 'text-rose-400'
                      }`}
                    >
                      {usernameMessage}
                    </p>
                  )}
                </div>

                <div>
                  <FieldLabel required>E-posta Adresi</FieldLabel>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ornek@eposta.com"
                      className="input-base pl-9"
                      required
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel required hint="En az 6 karakter">
                    Şifre
                  </FieldLabel>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="input-base pl-9 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 cursor-pointer"
                      aria-label="Şifreyi göster"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <FieldLabel required>Şifre Tekrar</FieldLabel>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="input-base pl-9"
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  disabled={usernameStatus === 'taken' || usernameStatus === 'checking'}
                  className="w-full mt-2"
                >
                  Hesap Oluştur
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              {!backendReady && (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    enterDemoMode();
                    router.push('/dashboard');
                  }}
                  className="w-full mt-3"
                >
                  <Sparkles className="h-4 w-4 text-emerald-500" />
                  Hemen Demo Modu ile Dene
                </Button>
              )}

              <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
                Zaten hesabınız var mı?{' '}
                <Link href="/giris" className="font-semibold text-emerald-500 hover:text-emerald-400">
                  Giriş yapın
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
