'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Button, FieldLabel } from '@/components/ui/Primitives';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getAuthErrorMessage } from '@/lib/supabase/auth';

export default function LoginPage() {
  const router = useRouter();
  const { login, profile, enterDemoMode, backendReady } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) router.replace('/dashboard');
  }, [profile, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError('Lütfen e-posta adresinizi ve şifrenizi girin.');
      return;
    }

    if (!backendReady) {
      setFormError(
        'Supabase yapılandırma anahtarları henüz ayarlanmamış (.env.local). Aşağıdan "Demo Modu ile Devam Et" seçeneğini kullanabilirsiniz.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
      toast.success('Giriş başarılı', 'ChartLog paneline yönlendiriliyorsunuz.');
      router.push('/dashboard');
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setFormError(msg);
      toast.error('Giriş yapılamadı', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = () => {
    enterDemoMode();
    toast.info('Demo Modu aktif', 'Örnek USD portföyleri ve global işlemlerle keşfe başlayabilirsiniz.');
    router.push('/dashboard');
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
          <div className="mb-6">
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Hesabınıza giriş yapın
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              İşlem günlüğünüze ve performans analitiğinize devam edin.
            </p>
          </div>

          {!backendReady && (
            <div className="mb-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-300 leading-relaxed">
              Supabase çevre değişkenleri (<code className="font-mono">.env.local</code>) henüz
              tanımlanmamış. Uygulamayı tüm özellikleriyle anında test etmek için{' '}
              <strong>Demo Modu</strong>nu kullanabilirsiniz.
            </div>
          )}

          {formError && (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Şifre <span className="text-rose-400">*</span>
                </label>
                <Link
                  href="/sifre-sifirla"
                  className="text-xs text-emerald-500 hover:text-emerald-400 transition-colors"
                >
                  Şifremi unuttum
                </Link>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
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
                  aria-label="Şifreyi göster veya gizle"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" loading={submitting} className="w-full mt-2">
              Giriş Yap
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[var(--border-subtle)]" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-[var(--bg-surface)] px-2.5 text-[var(--text-muted)]">veya</span>
            </div>
          </div>

          <Button type="button" variant="secondary" size="lg" onClick={handleDemo} className="w-full">
            <Sparkles className="h-4 w-4 text-emerald-500" />
            Demo Modu ile Devam Et
          </Button>

          <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
            Henüz hesabınız yok mu?{' '}
            <Link href="/kayit" className="font-semibold text-emerald-500 hover:text-emerald-400">
              Ücretsiz kayıt olun
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
