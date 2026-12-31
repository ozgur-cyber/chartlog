'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Calculator,
  CalendarDays,
  Check,
  FileSpreadsheet,
  Lock,
  Moon,
  Share2,
  ShieldCheck,
  Sun,
  Layers,
  Brain,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Button } from '@/components/ui/Primitives';
import { SiteStatsBadge } from '@/components/ui/SiteStatsBadge';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';

const MARKETS = [
  { name: 'Kripto', examples: 'BTCUSDT · ETHUSDT · SOLUSDT' },
  { name: 'Forex', examples: 'EURUSD · GBPUSD · USDJPY' },
  { name: 'ABD Borsaları', examples: 'NVDA · AAPL · TSLA · SPY' },
  { name: 'Emtia', examples: 'XAUUSD · XAGUSD · USOIL' },
  { name: 'Endeks / Vadeli', examples: 'NQ1! · ES1! · MNQ · US30' },
];

const FEATURES = [
  {
    icon: BarChart3,
    title: 'Derin Performans Analitiği',
    desc: 'Bakiye eğrisi, Profit Factor, Max Drawdown, ortalama R:R, haftanın günleri ve strateji kırılımlarıyla gerçek avantajınızı ölçün.',
  },
  {
    icon: CalendarDays,
    title: 'Aylık Kâr-Zarar Takvimi',
    desc: 'Her işlem gününü net USD P&L ve işlem adediyle renk kodlu takvimde izleyin; tek tıkla o günün tüm işlemlerini inceleyin.',
  },
  {
    icon: BookOpenCheck,
    title: 'Playbook ve Kural Uyum Skoru',
    desc: 'Kendi strateji kontrol listelerinizi oluşturun. Her işlemde kurallara ne kadar sadık kaldığınızı yüzdesel olarak takip edin.',
  },
  {
    icon: Brain,
    title: 'Duygu ve Psikoloji Analizi',
    desc: 'FOMO, sabırsızlık veya intikam işlemlerinin kâr/zarar üzerindeki net USD maliyetini verilerle tespit edin.',
  },
  {
    icon: FileSpreadsheet,
    title: 'CSV & Excel Toplu İçe Aktarım',
    desc: 'Borsa veya aracı kurum dökümlerinizi yükleyin, sütunları eşleştirin ve geçerli tüm işlemleri tek seferde günlüğe aktarın.',
  },
  {
    icon: Share2,
    title: 'Gizlilik Modlu Performans Kartı',
    desc: 'USD tutarlarını gizleyip yalnızca yüzde getiri, R oranı ve kazanma oranını gösteren şık özet kartlarını PNG olarak indirin.',
  },
];

const MINI_CALENDAR = [
  { d: 1, v: null },
  { d: 2, v: 840 },
  { d: 3, v: -310 },
  { d: 4, v: 1245 },
  { d: 5, v: 490 },
  { d: 6, v: null },
  { d: 7, v: null },
  { d: 8, v: 1120 },
  { d: 9, v: -425 },
  { d: 10, v: 985 },
  { d: 11, v: 640 },
  { d: 12, v: -180 },
  { d: 13, v: null },
  { d: 14, v: null },
  { d: 15, v: 1630 },
  { d: 16, v: 705 },
  { d: 17, v: 410 },
  { d: 18, v: -520 },
  { d: 19, v: 1105 },
  { d: 20, v: null },
  { d: 21, v: null },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { profile, enterDemoMode } = useAuth();
  const router = useRouter();

  const handleDemo = () => {
    enterDemoMode();
    router.push('/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="focus:outline-none">
            <Logo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[var(--text-secondary)]">
            <a href="#ozellikler" className="hover:text-[var(--text-primary)] transition-colors">
              Özellikler
            </a>
            <a href="#piyasalar" className="hover:text-[var(--text-primary)] transition-colors">
              Piyasalar
            </a>
            <a href="#araclar" className="hover:text-[var(--text-primary)] transition-colors">
              Araçlar
            </a>
            <a href="#ucretsiz" className="hover:text-[var(--text-primary)] transition-colors">
              Fiyatlandırma
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              aria-label="Tema değiştir"
              title={theme === 'dark' ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {profile ? (
              <Link href="/dashboard">
                <Button size="sm">
                  Panele Git
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/giris" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    Giriş Yap
                  </Button>
                </Link>
                <Link href="/kayit">
                  <Button size="sm">Ücretsiz Başla</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-16 sm:pt-24 sm:pb-24">
          <div className="max-w-3xl">
            <SiteStatsBadge variant="hero" className="mb-5" />
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-500 mb-4">
              Global Piyasalar · USD Bazlı İşlem Günlüğü
            </p>
            <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)]">
              İşlemlerinizi sadece kaydetmeyin, istatistiksel avantaja dönüştürün.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl">
              ChartLog; Kripto, Forex, ABD Borsaları, Emtia ve Vadeli piyasalarda işlem yapan
              yatırımcılar için geliştirilmiş, tamamen Türkçe ve USD odaklı yeni nesil işlem
              günlüğü ve performans analitiği platformudur.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <Link href="/kayit" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Ücretsiz Hesap Oluştur
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Button variant="secondary" size="lg" onClick={handleDemo} className="w-full sm:w-auto">
                Canlı Demo ile İncele
              </Button>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Tüm özellikler tamamen ücretsiz
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Çoklu portföy ve Prop Firm desteği
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                CSV & Excel toplu aktarım
              </span>
            </div>
          </div>

          {/* Product Preview Surface */}
          <div className="mt-10 sm:mt-14 surface-card rounded-2xl p-3.5 sm:p-6 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 sm:pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
                </div>
                <span className="text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] truncate">
                  ChartLog · Performans Özeti (USD)
                </span>
              </div>
              <span className="font-num text-xs font-semibold text-emerald-500 shrink-0">
                +$9.761,40 Net Kâr
              </span>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mt-4">
              {[
                { label: 'Toplam Net Kâr', val: '+$9.761,40', sub: '+%5,58 Getiri', tone: 'text-emerald-500' },
                { label: 'Kazanma Oranı', val: '%73,3', sub: '11 Kazanç · 4 Kayıp', tone: 'text-[var(--text-primary)]' },
                { label: 'Profit Factor', val: '4,10', sub: 'Ort. R:R +1,57R', tone: 'text-emerald-500' },
                { label: 'Max Drawdown', val: '-$846,40', sub: '-%0,48 Zirveden', tone: 'text-rose-400' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3 sm:p-3.5 min-w-0"
                >
                  <p className="text-[10px] sm:text-[11px] font-medium text-[var(--text-muted)] truncate">
                    {kpi.label}
                  </p>
                  <p className={`font-num text-base sm:text-xl font-bold mt-1 ${kpi.tone}`}>{kpi.val}</p>
                  <p className="text-[10px] sm:text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                    {kpi.sub}
                  </p>
                </div>
              ))}
            </div>

            {/* Equity Curve + Mini P&L Calendar Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 mt-4">
              <div className="lg:col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Bakiye Eğrisi (Equity Curve)</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Kümülatif USD büyüme seyri</p>
                  </div>
                  <span className="font-num text-xs text-emerald-500 font-semibold">+2,31R Ort. Kazanç</span>
                </div>
                <svg viewBox="0 0 540 170" className="w-full h-36 sm:h-40 overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="heroEqFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.26" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[30, 75, 120, 160].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      y1={y}
                      x2="540"
                      y2={y}
                      stroke="var(--chart-grid)"
                      strokeWidth="1"
                    />
                  ))}
                  <path
                    d="M0 148 L45 130 L90 112 L135 124 L180 92 L225 76 L270 96 L315 74 L360 58 L405 68 L450 42 L495 28 L540 16 L540 170 L0 170 Z"
                    fill="url(#heroEqFill)"
                  />
                  <path
                    d="M0 148 L45 130 L90 112 L135 124 L180 92 L225 76 L270 96 L315 74 L360 58 L405 68 L450 42 L495 28 L540 16"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="540" cy="16" r="4" fill="#10b981" />
                </svg>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] p-3 sm:p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">Aylık Kâr-Zarar Takvimi</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Günlük net USD dağılımı</p>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">15 İşlem Günü</span>
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((day) => (
                    <div key={day} className="text-[10px] font-medium text-center text-[var(--text-muted)] pb-1">
                      {day}
                    </div>
                  ))}
                  {MINI_CALENDAR.map((cell) => {
                    const isProfit = cell.v !== null && cell.v > 0;
                    const isLoss = cell.v !== null && cell.v < 0;
                    const compactLabel =
                      cell.v === null
                        ? '—'
                        : Math.abs(cell.v) >= 1000
                          ? `${cell.v > 0 ? '+' : '-'}$${(Math.abs(cell.v) / 1000).toFixed(1).replace(/\.0$/, '')}K`
                          : `${cell.v > 0 ? '+' : '-'}$${Math.abs(cell.v)}`;
                    const fullLabel =
                      cell.v === null ? '—' : `${cell.v > 0 ? '+' : '-'}$${Math.abs(cell.v)}`;
                    return (
                      <div
                        key={cell.d}
                        className={`rounded-md px-0.5 py-1.5 sm:p-1.5 border text-center min-w-0 ${
                          isProfit
                            ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400'
                            : isLoss
                              ? 'bg-rose-500/12 border-rose-500/25 text-rose-400'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        <div className="text-[9px] opacity-70 text-left px-0.5 leading-none">{cell.d}</div>
                        <div className="font-num text-[9px] font-semibold mt-1 leading-none tracking-tighter sm:hidden whitespace-nowrap">
                          {compactLabel}
                        </div>
                        <div className="font-num hidden sm:block text-[10px] font-semibold mt-0.5 whitespace-nowrap">
                          {fullLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Global Markets */}
        <section id="piyasalar" className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]/55">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-500">
                  Global Piyasa Desteği
                </p>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">
                  Tüm global piyasalar tek USD standardında
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-sm">
                Kur karmaşası olmadan tüm kripto, forex, hisse, emtia ve vadeli işlemlerinizi
                yalnızca USD ($) bazında ölçün.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {MARKETS.map((m) => (
                <div
                  key={m.name}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{m.name}</p>
                  <p className="font-num text-[11px] text-[var(--text-muted)] mt-1.5">{m.examples}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="ozellikler" className="mx-auto max-w-6xl px-4 sm:px-6 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-500">
              Platform Yetenekleri
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2">
              Disiplinli yatırımcının ihtiyaç duyduğu her araç bir arada
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-2.5 leading-relaxed">
              Karmaşık elektronik tabloları bırakın. İşlem kaydından psikoloji analizine,
              risk hesaplayıcıdan paylaşılabilir özet kartlarına kadar eksiksiz iş akışı.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="surface-card rounded-xl p-5 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-emerald-500 mb-4">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{f.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Built-in Tools Strip */}
        <section id="araclar" className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/40">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="surface-card rounded-xl p-5">
              <Calculator className="h-5 w-5 text-emerald-500 mb-3" />
              <h3 className="text-sm font-semibold">Risk ve Pozisyon Hesaplayıcı</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                USD hesap bakiyeniz, risk yüzdeniz, giriş ve stop seviyenize göre önerilen lot/adet
                ve hedef R:R oranlarını anlık hesaplayın.
              </p>
            </div>
            <div className="surface-card rounded-xl p-5">
              <Layers className="h-5 w-5 text-sky-400 mb-3" />
              <h3 className="text-sm font-semibold">Çoklu Portföy & Prop Firm Takibi</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                Kripto, Forex, Prop Firm ve Demo hesaplarınızı ayrı başlangıç bakiyesi ve saat
                dilimiyle yönetin, tek tıkla filtreleyin.
              </p>
            </div>
            <div className="surface-card rounded-xl p-5">
              <ShieldCheck className="h-5 w-5 text-emerald-500 mb-3" />
              <h3 className="text-sm font-semibold">Katı Kullanıcı İzolasyonu</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                Supabase Auth, Row-Level Security (RLS) ve özel Storage güvenlik politikalarıyla tüm
                işlemleriniz ve grafik ekran görüntüleriniz yalnızca size özeldir.
              </p>
            </div>
          </div>
        </section>

        {/* Free Banner CTA */}
        <section id="ucretsiz" className="mx-auto max-w-6xl px-4 sm:px-6 py-20">
          <div className="surface-card rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 mb-2">
                <Lock className="h-3.5 w-3.5" />
                Kredi Kartı Gerekmez · Abonelik Duvarı Yok
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                ChartLog şu an herkes için %100 ücretsiz.
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
                Sınırsız işlem kaydı, çoklu portföy, Playbook, CSV/Excel içe aktarma, grafik ekran
                görüntüsü yükleme ve PNG performans kartı dahil tüm özelliklere hemen erişin.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link href="/kayit">
                <Button size="lg">
                  Hemen Kayıt Ol
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Button variant="secondary" size="lg" onClick={handleDemo}>
                Demo Modunu Aç
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <span>· Global Piyasalar için USD Bazlı İşlem Günlüğü</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/giris" className="hover:text-[var(--text-primary)] transition-colors">
              Giriş Yap
            </Link>
            <Link href="/kayit" className="hover:text-[var(--text-primary)] transition-colors">
              Kayıt Ol
            </Link>
            <button
              type="button"
              onClick={handleDemo}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Canlı Demo
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
