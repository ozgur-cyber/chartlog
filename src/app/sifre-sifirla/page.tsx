'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Button, FieldLabel } from '@/components/ui/Primitives';
import { sendPasswordReset, getAuthErrorMessage } from '@/lib/supabase/auth';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export default function ResetPasswordPage() {
  const { backendReady } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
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

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-7">
          <Link href="/">
            <Logo size="lg" />
          </Link>
        </div>

        <div className="surface-card rounded-2xl p-6 sm:p-8">
          {sent ? (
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

              <form onSubmit={handleSubmit} className="space-y-4">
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
