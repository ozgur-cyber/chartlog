'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ListOrdered,
  CalendarDays,
  BookOpenCheck,
  Calculator,
  Tags,
  Share2,
  Briefcase,
  UserCog,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Plus,
  MailWarning,
  RotateCcw,
  Sparkles,
  Newspaper,
  ClipboardCheck,
  Users,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Button, Skeleton } from '@/components/ui/Primitives';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { NewsAlertMonitor } from '@/components/alerts/NewsAlertMonitor';
import { SiteStatsBadge } from '@/components/ui/SiteStatsBadge';
import { AnnouncementBanner } from '@/components/layout/AnnouncementBanner';
import { checkAdminStatus } from '@/lib/admin';
import { cn, formatUSD } from '@/lib/format';

const CORE_NAV_ITEMS = [
  { href: '/dashboard', label: 'Ana Panel', icon: LayoutDashboard },
  { href: '/islemler', label: 'İşlem Günlüğü', icon: ListOrdered },
  { href: '/takvim', label: 'Kâr-Zarar Takvimi', icon: CalendarDays },
  { href: '/topluluk', label: 'Topluluk', icon: Users },
];

const COLLAPSIBLE_NAV_GROUPS = [
  {
    id: 'tools',
    label: 'Piyasa & Araçlar',
    items: [
      { href: '/ekonomik-takvim', label: 'Ekonomik Takvim', icon: Newspaper },
      { href: '/gunluk-plan', label: 'Sabah Rutini & Plan', icon: ClipboardCheck },
      { href: '/koc', label: 'Performans Koçu', icon: Sparkles },
      { href: '/playbook', label: 'Playbook & Kurallar', icon: BookOpenCheck },
      { href: '/hesaplayici', label: 'Risk Hesaplayıcı', icon: Calculator },
    ],
  },
  {
    id: 'account',
    label: 'Hesap & Ayarlar',
    items: [
      { href: '/portfoyler', label: 'Portföyler / Hesaplar', icon: Briefcase },
      { href: '/etiketler', label: 'Strateji & Psikoloji', icon: Tags },
      { href: '/paylas', label: 'Performans Kartı', icon: Share2 },
      { href: '/profil', label: 'Profil & Güvenlik', icon: UserCog },
    ],
  },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    profile,
    loading: authLoading,
    isDemoMode,
    emailVerified,
    logout,
    sendVerification,
    refreshProfile,
  } = useAuth();
  const { accounts, trades, selectedAccountId, setSelectedAccountId, resetDemoData } = useData();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();

  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const mobileOpen = mobileOpenPath === pathname;
  const setMobileOpen = (open: boolean) => setMobileOpenPath(open ? pathname : null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!authLoading && !profile) {
      router.replace('/giris');
    }
  }, [authLoading, profile, router]);

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      if (isDemoMode || !profile) {
        if (active) setIsAdmin(false);
        return;
      }
      const res = await checkAdminStatus();
      if (active) setIsAdmin(res.isAdmin);
    }
    void verifyAdmin();
    return () => {
      active = false;
    };
  }, [isDemoMode, profile]);

  if (authLoading || !profile) {
    return (
      <div className="min-h-screen flex bg-[var(--bg-canvas)]">
        <div className="hidden lg:block w-64 border-r border-[var(--border-subtle)] p-5 space-y-4">
          <Skeleton className="h-9 w-36" />
          <div className="space-y-2 pt-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        </div>
        <div className="flex-1 p-6 space-y-5">
          <Skeleton className="h-12 w-full" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  // Compute current total USD balance across selected or all accounts
  const relevantAccounts =
    selectedAccountId === 'all'
      ? accounts
      : accounts.filter((a) => a.id === selectedAccountId);
  const initialSum = relevantAccounts.reduce((acc, a) => acc + (a.initialBalance || 0), 0);
  const realizedPnl = trades
    .filter(
      (t) =>
        t.status === 'closed' &&
        (selectedAccountId === 'all' || t.accountId === selectedAccountId)
    )
    .reduce((acc, t) => acc + (t.netPnl || 0), 0);
  const currentEquity = initialSum + realizedPnl;

  const handleLogout = async () => {
    await logout();
    toast.info('Oturum kapatıldı');
    router.push('/');
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    try {
      await sendVerification();
      toast.success('Doğrulama e-postası tekrar gönderildi', 'Gelen kutunuzu kontrol edin.');
    } catch {
      toast.error('E-posta gönderilemedi', 'Lütfen birkaç dakika sonra tekrar deneyin.');
    } finally {
      setResendingEmail(false);
    }
  };

  const isNavItemActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const toggleGroup = (groupId: string, currentlyOpen: boolean) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !currentlyOpen }));
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 sm:h-16 px-4 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
        <Link href="/dashboard">
          <Logo size="md" showSubtitle />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Menüyü kapat"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Compact Live Equity Pill */}
      <div className="px-3.5 pt-3 pb-2">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-3 py-2.5">
          <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
            <span>Güncel Toplam Bakiye</span>
            <span className="font-mono font-semibold text-emerald-500">USD</span>
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <p className="font-num text-base font-bold text-[var(--text-primary)]">
              {formatUSD(currentEquity)}
            </p>
            <p
              className={cn(
                'font-num text-[11px] font-medium truncate',
                realizedPnl > 0
                  ? 'text-emerald-500'
                  : realizedPnl < 0
                    ? 'text-rose-400'
                    : 'text-[var(--text-muted)]'
              )}
            >
              {formatUSD(realizedPnl, { showSign: true })}
            </p>
          </div>
        </div>
      </div>

      {/* Clean Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-1.5 space-y-3">
        {isAdmin && (
          <Link
            href="/admin"
            className={cn(
              'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors',
              isNavItemActive('/admin')
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/45'
                : 'bg-amber-500/10 text-amber-400 hover:text-amber-300 hover:bg-amber-500/15 border border-amber-500/25'
            )}
          >
            <span className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Admin Panel</span>
            </span>
            <span className="rounded bg-amber-500/20 border border-amber-500/35 px-1.5 py-0.5 text-[9px] font-bold">
              KURUCU
            </span>
          </Link>
        )}

        {/* Core 4 Everyday Pages */}
        <div className="space-y-0.5">
          {CORE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                  active
                    ? 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/20'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Collapsible Secondary Groups */}
        {COLLAPSIBLE_NAV_GROUPS.map((group) => {
          const hasActiveChild = group.items.some((i) => isNavItemActive(i.href));
          const isOpen =
            openGroups[group.id] !== undefined ? openGroups[group.id] : hasActiveChild;

          return (
            <div key={group.id} className="pt-2 border-t border-[var(--border-subtle)]/70">
              <button
                type="button"
                onClick={() => toggleGroup(group.id, isOpen)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <span>{group.label}</span>
                  <span className="rounded-md bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-1.5 py-0.2 text-[10px] font-num">
                    {group.items.length}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 transition-transform duration-200',
                    isOpen && 'rotate-180 text-emerald-500'
                  )}
                />
              </button>

              {isOpen && (
                <div className="mt-1 space-y-0.5 pl-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                          active
                            ? 'bg-emerald-500/12 text-emerald-500 border border-emerald-500/20'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            active ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                          )}
                        />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="p-3 border-t border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] px-3 py-2.5">
          <Link href="/profil" className="flex items-center gap-2.5 min-w-0 flex-1 group">
            <UserAvatar
              username={profile.username}
              avatarUrl={profile.avatarUrl}
              isFounder={isAdmin}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-emerald-500 transition-colors truncate">
                @{profile.username}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">{profile.email}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            title="Çıkış Yap"
            aria-label="Çıkış Yap"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <NewsAlertMonitor />
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/65 backdrop-blur-xs flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-72 max-w-[85vw] h-full bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-9 w-9 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Menüyü aç"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Account Filter Select */}
            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
              <span className="hidden sm:inline text-xs text-[var(--text-muted)] shrink-0">Portföy:</span>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                aria-label="Portföy seçimi"
                className="input-base !py-1.5 !px-2.5 sm:!px-3 !text-xs font-medium w-full sm:w-[230px] min-w-0"
              >
                <option value="all">Tüm Portföyler ({accounts.length})</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatUSD(acc.initialBalance, { decimals: 0 })})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <SiteStatsBadge variant="topbar" />

            {isDemoMode && (
              <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Demo Modu</span>
                <button
                  type="button"
                  onClick={() => {
                    resetDemoData();
                    toast.info('Demo verileri sıfırlandı');
                  }}
                  title="Demo verilerini varsayılana döndür"
                  className="ml-1 hover:text-amber-200 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            )}

            {isAdmin && (
              <Link
                href="/admin"
                title="Admin Panel (Kurucu)"
                aria-label="Admin Panel"
                className={cn(
                  'h-9 px-2.5 shrink-0 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors',
                  pathname === '/admin' || pathname.startsWith('/admin/')
                    ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                )}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}

            <Link href="/islemler?yeni=1">
              <Button size="sm" className="!px-2.5 sm:!px-3" aria-label="Yeni İşlem">
                <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Yeni İşlem</span>
              </Button>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              aria-label="Tema değiştir"
              title={theme === 'dark' ? 'Açık Tema' : 'Koyu Tema'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Live Active & Registered Users Strip */}
        <SiteStatsBadge variant="mobile-bar" />

        {/* Global Admin Announcement Banner */}
        <AnnouncementBanner />

        {/* Unverified Email Warning Banner (live mode only) */}
        {!isDemoMode && !emailVerified && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-300">
            <div className="flex items-center gap-2">
              <MailWarning className="h-4 w-4 shrink-0" />
              <span>
                E-posta adresiniz henüz doğrulanmadı. Hesap güvenliğiniz için gelen kutunuzdaki
                doğrulama bağlantısına tıklayın.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button size="xs" variant="secondary" onClick={refreshProfile}>
                Doğruladım, Yenile
              </Button>
              <Button size="xs" variant="outline" loading={resendingEmail} onClick={handleResendVerification}>
                Tekrar Gönder
              </Button>
            </div>
          </div>
        )}

        {/* Main View */}
        <main className="flex-1 px-3 py-4 pb-24 sm:p-6 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobil alt menü"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-15">
            {[
              { href: '/dashboard', label: 'Panel', icon: LayoutDashboard },
              { href: '/islemler', label: 'İşlemler', icon: ListOrdered },
              { href: '/takvim', label: 'Takvim', icon: CalendarDays },
              { href: '/ekonomik-takvim', label: 'Haberler', icon: Newspaper },
            ].map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors',
                    active ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                  )}
                >
                  <Icon className="h-4.5 w-4.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex flex-col items-center justify-center gap-1 text-[10px] font-medium text-[var(--text-muted)] active:text-[var(--text-primary)] cursor-pointer"
            >
              <Menu className="h-4.5 w-4.5" />
              <span>Menü</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
