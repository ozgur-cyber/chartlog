# ChartLog — Profesyonel İşlem Günlüğü (Trading Journal)

**ChartLog**, global piyasalarda (**Kripto, Forex, ABD Borsaları, Emtia, Endeks/Vadeli**) işlem yapan yatırımcılar için geliştirilmiş, çok kullanıcılı, tamamen **Türkçe** ve **USD ($)** bazlı modern bir işlem günlüğü ve performans analitiği uygulamasıdır.

## Öne Çıkan Özellikler

- **%100 Türkçe ve USD Odaklı:** Tüm etiketler, metrikler, tarih/sayı formatları Türkçe; tüm hesaplamalar yalnızca USD (`$`) üzerinden yapılır.
- **Koyu & Açık Tema (Dark / Light Mode):** Varsayılan rafine koyu tema ve tek tıkla açık tema geçişi.
- **Kimlik Doğrulama & Güvenlik (Supabase Auth + RLS):** E-posta/Şifre ile kayıt ve giriş, Postgres RPC üzerinden gerçek zamanlı **benzersiz kullanıcı adı** kontrolü, e-posta doğrulama ve şifre sıfırlama.
- **Çoklu Portföy / Hesap Yönetimi:** Kripto, Forex, Prop Firm, ABD Hisse veya Demo hesaplar için ayrı başlangıç bakiyesi (USD) ve saat dilimi ayarları.
- **İşlem Günlüğü:**
  - Manuel işlem ekleme/düzenleme, otomatik Net Kâr/Zarar (`$` ve `%`) ve `R:R` hesaplama.
  - Strateji, duygu/psikoloji ve hata etiketleri, işlem öncesi/sonrası notlar.
  - **Supabase Storage** destekli özel (private) grafik ekran görüntüsü yükleme, imzalı URL (signed URL) önizleme ve silme.
  - **CSV / Excel (`.csv`, `.xlsx`) Toplu İçe Aktarma:** Sütun eşleştirme (column mapping) önizlemesi, satır doğrulama ve geçerli işlemlerin Supabase PostgreSQL'e toplu yazımı.
  - Gelişmiş arama, çoklu filtreleme ve sıralama.
- **Ana Panel (Dashboard) & Analitik:**
  - 8 temel KPI kartı (Toplam Net P&L, Win Rate, Profit Factor, Ort. Kazanç/Kayıp, Ort. R:R, Max Drawdown, Toplam İşlem, Playbook Uyum Skoru).
  - Bakiye Eğrisi (Equity Curve), Strateji Kıyaslama, Haftanın Günlerine Göre P&L, Duygu/Psikoloji Kazanma Oranı ve En İyi/En Zayıf Semboller.
- **Aylık Kâr-Zarar Takvimi (P&L Calendar):** Günlük net USD P&L ve işlem adedi yoğunluk haritası; güne tıklandığında o günün işlem detay modalı.
- **Playbook & Kural Uyumluluk Skoru:** Özel strateji kontrol listeleri oluşturma ve işlem kaydında anlık uyum skoru (`%`) hesaplama.
- **Risk ve Pozisyon Büyüklüğü Hesaplayıcı:** USD bakiye, risk yüzdesi, giriş/stop ve kontrat çarpanına göre anlık lot/adet ve R:R projeksiyon tablosu.
- **Gizlilik Modlu Paylaşılabilir Performans Kartı:** Günlük/Haftalık/Aylık/Tümü dönemleri için USD tutarlarını gizleyebilen ("Gizlilik Modu") yüksek çözünürlüklü **PNG indirme** özelliği.
- **Anında Demo Modu:** Supabase anahtarları henüz girilmeden önce uygulamayı örnek global işlemlerle test edebilmeniz için yerleşik yerel Demo Modu.

---

## Teknoloji Yığını

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Stil:** Tailwind CSS v4 + CSS Değişken Tabanlı Tema Sistemi
- **Grafikler & İkonlar:** Recharts + Lucide React
- **Altyapı:** Supabase (Auth, PostgreSQL 17 + Row-Level Security, Private Storage)
- **Dağıtım:** Netlify (Next.js Runtime)
- **İçe Aktarma & Dışa Aktarma:** SheetJS (`xlsx`) + `html-to-image` (PNG)

---

## Proje Yapısı

```text
chartlog/
├── netlify.toml                                          # Netlify Next.js 16 dağıtım yapılandırması
├── supabase/migrations/20261226000001_chartlog_init.sql  # İzole chartlog_* şeması, RLS, RPC ve Storage politikaları
├── .env.example                                          # Supabase çevre değişkeni şablonu
└── src/
    ├── app/
    │   ├── page.tsx                 # Açılış sayfası (Landing Page)
    │   ├── giris/page.tsx           # Giriş ekranı
    │   ├── kayit/page.tsx           # Benzersiz kullanıcı adlı kayıt ekranı
    │   ├── sifre-sifirla/page.tsx   # Şifre sıfırlama ekranı
    │   └── (app)/                   # Kimlik doğrulamalı uygulama rotaları
    │       ├── dashboard/page.tsx   # Ana Panel & Analitik
    │       ├── islemler/page.tsx    # İşlem Günlüğü (Manuel + CSV/Excel)
    │       ├── takvim/page.tsx      # Aylık Kâr-Zarar Takvimi
    │       ├── playbook/page.tsx    # Playbook & İşlem Kuralları
    │       ├── hesaplayici/page.tsx # Risk & Pozisyon Hesaplayıcı
    │       ├── etiketler/page.tsx   # Strateji, Duygu & Hata Yönetimi
    │       ├── paylas/page.tsx      # Gizlilik Modlu Performans Kartı (PNG)
    │       ├── portfoyler/page.tsx  # Çoklu Portföy / Hesap Ayarları
    │       └── profil/page.tsx      # Profil, Şifre & Hesap Silme
    ├── components/                  # Yeniden kullanılabilir UI ve modül bileşenleri
    ├── context/                     # Auth, Data, Theme ve Toast bağlamları
    ├── lib/
    │   ├── supabase/                # Supabase client, Auth, PostgreSQL DB, Storage
    │   ├── calculations.ts          # P&L, R:R, Equity Curve, Drawdown motoru
    │   ├── format.ts                # Türkçe tarih/sayı ve USD formatlayıcılar
    │   └── demo-data.ts             # Demo Modu örnek portföy ve işlemleri
    └── types/index.ts               # Tüm TypeScript domain tipleri
```

---

## Kurulum Adımları

### 1. Bağımlılıkları Yükleyin

```bash
npm install
```

### 2. Supabase Veritabanı ve Şema Kurulumu

1. [Supabase Dashboard](https://supabase.com/dashboard) üzerinden projenizi seçin veya yeni bir proje oluşturun.
2. `supabase/migrations/20261226000001_chartlog_init.sql` dosyasını Supabase SQL Editor veya Supabase CLI ile uygulayın.
3. Bu göç (migration) dosyası izole `chartlog_*` tablolarını (`chartlog_profiles`, `chartlog_accounts`, `chartlog_playbooks`, `chartlog_tags`, `chartlog_trades`), sahip bazlı Row-Level Security (RLS) politikalarını, güvenli RPC fonksiyonlarını ve özel `chartlog-screenshots` Storage bucket'ını oluşturur.

### 3. Çevre Değişkenlerini (`.env.local`) Ayarlayın

`.env.example` dosyasını `.env.local` olarak kopyalayıp Supabase proje bilgilerinizle doldurun:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_key
```

> **Not:** `.env.local` henüz tanımlanmamışsa uygulama otomatik olarak **Demo Modu** seçeneğini sunar; böylece kurulum öncesi tüm sayfaları anında deneyebilirsiniz.

### 4. Uygulamayı Çalıştırın

```bash
# Geliştirme sunucusu
npm run dev

# Üretim derlemesi
npm run build
npm run start
```

### 5. Netlify Dağıtımı

Repo kökünde bulunan `netlify.toml`, Next.js 16 için hazırdır (`command = "npm run build"`, `publish = ".next"`, `NODE_VERSION = "22"`). Netlify site ayarlarında `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` değişkenlerini tanımlayıp yeniden dağıtmanız yeterlidir.
