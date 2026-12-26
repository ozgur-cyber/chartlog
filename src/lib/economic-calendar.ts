export type EconomicImpact = 'High' | 'Medium' | 'Low' | 'Holiday';

export interface EconomicCalendarEvent {
  id: string;
  title: string;
  country: string;
  date: string;
  impact: EconomicImpact;
  forecast: string;
  previous: string;
  actual: string;
}

export interface EconomicCalendarResponse {
  source: string;
  updatedAt: string;
  count: number;
  events: EconomicCalendarEvent[];
}

export interface CurrencyMeta {
  code: string;
  flag: string;
  label: string;
}

export const CURRENCIES: CurrencyMeta[] = [
  { code: 'USD', flag: '🇺🇸', label: 'ABD Doları' },
  { code: 'EUR', flag: '🇪🇺', label: 'Euro' },
  { code: 'GBP', flag: '🇬🇧', label: 'İngiliz Sterlini' },
  { code: 'JPY', flag: '🇯🇵', label: 'Japon Yeni' },
  { code: 'CAD', flag: '🇨🇦', label: 'Kanada Doları' },
  { code: 'AUD', flag: '🇦🇺', label: 'Avustralya Doları' },
  { code: 'CHF', flag: '🇨🇭', label: 'İsviçre Frangı' },
  { code: 'NZD', flag: '🇳🇿', label: 'Yeni Zelanda Doları' },
  { code: 'CNY', flag: '🇨🇳', label: 'Çin Yuanı' },
];

export const CURRENCY_MAP: Record<string, CurrencyMeta> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c])
);

interface TranslationRule {
  pattern: RegExp;
  tr: string;
  note?: string;
}

const TRANSLATION_RULES: TranslationRule[] = [
  {
    pattern: /non-?farm employment change/i,
    tr: 'Tarım Dışı İstihdam (NFP)',
    note: 'Beklentiden yüksek gelirse USD güçlenir; XAUUSD, EURUSD ve endekslerde sert volatilite yaratır.',
  },
  {
    pattern: /adp non-?farm employment change|adp weekly employment change/i,
    tr: 'ADP Özel Sektör İstihdam Değişimi',
    note: 'NFP öncesi öncü istihdam verisidir; beklenti üstü veri USD için pozitif algılanır.',
  },
  {
    pattern: /core pce price index/i,
    tr: 'Çekirdek PCE Fiyat Endeksi (Fed Enflasyon Göstergesi)',
    note: 'Fed’in en yakından izlediği enflasyon verisidir. Yüksek gelmesi faiz indirimi beklentisini azaltır ve USD’yi destekler.',
  },
  {
    pattern: /core cpi/i,
    tr: 'Çekirdek TÜFE (Enflasyon)',
    note: 'Gıda ve enerji hariç enflasyon. Beklenti üstü veri genellikle USD’yi güçlendirir, Altın üzerinde baskı kurar.',
  },
  {
    pattern: /tokyo core cpi/i,
    tr: 'Tokyo Çekirdek TÜFE (Enflasyon)',
    note: 'Japonya enflasyonunun öncü göstergesidir; JPY paritelerinde hareketlilik yaratır.',
  },
  {
    pattern: /boj core cpi/i,
    tr: 'BOJ Çekirdek TÜFE',
    note: 'Japonya Merkez Bankası çekirdek enflasyon göstergesidir.',
  },
  {
    pattern: /\bcpi\b/i,
    tr: 'TÜFE (Tüketici Fiyat Endeksi)',
    note: 'Ana enflasyon verisi. Beklentiden yüksek veri faiz artışı/sıkı duruş beklentisiyle ilgili para birimini güçlendirir.',
  },
  {
    pattern: /core ppi/i,
    tr: 'Çekirdek ÜFE (Üretici Fiyat Endeksi)',
    note: 'Tüketici enflasyonuna öncülük eden üretici maliyet verisidir.',
  },
  {
    pattern: /\bppi\b/i,
    tr: 'ÜFE (Üretici Fiyat Endeksi)',
    note: 'Üretici enflasyonu; beklenti üstü veri USD için pozitif fiyatlanabilir.',
  },
  {
    pattern: /fomc statement|federal funds rate/i,
    tr: 'FOMC Faiz Kararı ve Açıklaması',
    note: 'Piyasanın en kritik olayıdır. Karar ve metindeki ton tüm USD, Altın, Kripto ve endekslerde sert hareket yaratır.',
  },
  {
    pattern: /fomc press conference/i,
    tr: 'FOMC Basın Toplantısı (Fed Başkanı)',
    note: 'Soru-cevap sırasındaki şahin/güvercin mesajlar yönü aniden tersine çevirebilir.',
  },
  {
    pattern: /fomc meeting minutes/i,
    tr: 'FOMC Toplantı Tutanakları',
    note: 'Fed üyelerinin faiz patikasına dair görüş ayrılıklarını gösterir.',
  },
  {
    pattern: /fed chair powell speaks/i,
    tr: 'Fed Başkanı Powell Konuşması',
    note: 'Faiz ve enflasyon vurguları USD ve Altın’da ani iğneler oluşturabilir.',
  },
  {
    pattern: /unemployment claims/i,
    tr: 'Haftalık İşsizlik Maaşı Başvuruları',
    note: 'Beklentiden düşük başvuru güçlü işgücü piyasası anlamına gelir ve USD’yi destekler.',
  },
  {
    pattern: /unemployment rate/i,
    tr: 'İşsizlik Oranı',
    note: 'İşsizliğin beklentiden düşük gelmesi para birimi için pozitif, yüksek gelmesi negatiftir.',
  },
  {
    pattern: /average hourly earnings/i,
    tr: 'Ortalama Saatlik Kazançlar',
    note: 'Ücret enflasyonunu ölçer; yüksek artış enflasyon riski nedeniyle USD’yi güçlendirebilir.',
  },
  {
    pattern: /final gdp price index/i,
    tr: 'Nihai GSYH Fiyat Endeksi',
    note: 'Ekonomideki genel fiyat baskısını ölçen çeyreklik deflatördür.',
  },
  {
    pattern: /advance gdp|prelim gdp|final gdp|\bgdp\b/i,
    tr: 'GSYH (Ekonomik Büyüme)',
    note: 'Ülke ekonomisinin büyüme hızı. Beklentinin üzerinde büyüme ilgili para birimini destekler.',
  },
  {
    pattern: /core retail sales/i,
    tr: 'Çekirdek Perakende Satışlar',
    note: 'Otomobil hariç tüketici harcamalarını ölçer; güçlü veri USD için pozitiftir.',
  },
  {
    pattern: /retail sales/i,
    tr: 'Perakende Satışlar',
    note: 'Tüketici harcamalarının ana göstergesidir; yüksek veri büyümeyi destekler.',
  },
  {
    pattern: /ism manufacturing pmi/i,
    tr: 'ISM İmalat PMI',
    note: '50 üzeri büyüme, altı daralma anlamına gelir. ABD sanayisi için kritik veridir.',
  },
  {
    pattern: /ism services pmi/i,
    tr: 'ISM Hizmet PMI',
    note: 'ABD ekonomisinin büyük kısmını oluşturan hizmet sektörünün öncü göstergesidir.',
  },
  {
    pattern: /flash manufacturing pmi/i,
    tr: 'Öncü İmalat PMI',
    note: '50 üzeri değerler sektörel genişlemeye işaret eder.',
  },
  {
    pattern: /flash services pmi/i,
    tr: 'Öncü Hizmet PMI',
    note: 'Hizmet sektöründeki aktivite hızını ölçer.',
  },
  {
    pattern: /cb consumer confidence/i,
    tr: 'CB Tüketici Güveni',
    note: 'Tüketicilerin ekonomiye güvenini ölçer; beklenti üstü veri USD için pozitiftir.',
  },
  {
    pattern: /consumer confidence|consumer sentiment/i,
    tr: 'Tüketici Güveni Endeksi',
    note: 'Hanehalkı harcama eğiliminin öncü göstergesidir.',
  },
  {
    pattern: /core durable goods orders/i,
    tr: 'Çekirdek Dayanıklı Mal Siparişleri',
    note: 'Ulaşım hariç uzun ömürlü mal siparişleridir; sanayi talebini gösterir.',
  },
  {
    pattern: /durable goods orders/i,
    tr: 'Dayanıklı Mal Siparişleri',
    note: 'Fabrikalara verilen yeni sipariş hacmini ölçer.',
  },
  {
    pattern: /personal income/i,
    tr: 'Kişisel Gelirler',
  },
  {
    pattern: /personal spending/i,
    tr: 'Kişisel Harcamalar',
  },
  {
    pattern: /new home sales/i,
    tr: 'Yeni Konut Satışları',
  },
  {
    pattern: /existing home sales/i,
    tr: 'Mevcut Konut Satışları',
  },
  {
    pattern: /crude oil inventories/i,
    tr: 'Ham Petrol Stokları',
    note: 'Beklentiden fazla stok artışı petrol (WTI/Brent) fiyatları üzerinde baskı yaratabilir.',
  },
  {
    pattern: /natural gas storage/i,
    tr: 'Doğal Gaz Stokları',
  },
  {
    pattern: /jolts job openings/i,
    tr: 'JOLTS Açık İş Pozisyonları',
    note: 'İşgücü talebini ölçer; yüksek veri sıkı istihdam piyasası olarak USD’yi destekler.',
  },
  {
    pattern: /monetary policy meeting minutes/i,
    tr: 'Para Politikası Toplantı Tutanakları',
  },
  {
    pattern: /boc summary of deliberations/i,
    tr: 'Kanada Merkez Bankası (BOC) Tutanak Özeti',
  },
  {
    pattern: /boj gov .* speaks/i,
    tr: 'Japonya Merkez Bankası (BOJ) Başkanı Konuşması',
    note: 'Faiz ve yen müdahalesi sinyalleri USDJPY’de sert hareket yaratabilir.',
  },
  {
    pattern: /ecb press conference|main refinancing rate/i,
    tr: 'ECB Faiz Kararı / Basın Toplantısı',
    note: 'Euro Bölgesi para politikası kararı; EUR paritelerinde yüksek volatilite oluşturur.',
  },
  {
    pattern: /bank holiday/i,
    tr: 'Resmi Tatil (Bankalar Kapalı)',
    note: 'İlgili piyasada likidite düşük olabilir; ani spread açılmalarına dikkat edin.',
  },
  {
    pattern: /current account/i,
    tr: 'Cari İşlemler Dengesi',
  },
  {
    pattern: /loan prime rate/i,
    tr: 'Kredi Faiz Oranı (LPR)',
  },
  {
    pattern: /richmond manufacturing index/i,
    tr: 'Richmond İmalat Endeksi',
  },
  {
    pattern: /housing starts/i,
    tr: 'Konut Başlangıçları',
  },
  {
    pattern: /import prices/i,
    tr: 'İthalat Fiyatları',
  },
  {
    pattern: /private sector credit/i,
    tr: 'Özel Sektör Kredi Büyümesi',
  },
  {
    pattern: /api weekly statistical bulletin/i,
    tr: 'API Haftalık Petrol Stok Raporu',
  },
];

export function translateEvent(title: string): { trTitle: string; note?: string; period?: string } {
  let period: string | undefined;
  if (/\bm\/m\b/i.test(title)) period = 'Aylık';
  else if (/\bq\/q\b/i.test(title)) period = 'Çeyreklik';
  else if (/\by\/y\b/i.test(title)) period = 'Yıllık';
  else if (/\bytd\/y\b/i.test(title)) period = 'Yılbaşından Bu Yana';

  for (const rule of TRANSLATION_RULES) {
    if (rule.pattern.test(title)) {
      return {
        trTitle: period && !rule.tr.includes(period) ? `${rule.tr} (${period})` : rule.tr,
        note: rule.note,
        period,
      };
    }
  }

  return { trTitle: title, period };
}

export interface MarketSessionInfo {
  id: 'asia' | 'london' | 'newyork' | 'overlap';
  name: string;
  city: string;
  openUtc: number; // hour in UTC (0-23)
  closeUtc: number; // hour in UTC (0-23)
  isOpen: boolean;
  localHoursText: string;
  accent: string;
}

function isForexWeekend(now: Date): boolean {
  const day = now.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
  const hour = now.getUTCHours();
  if (day === 6) return true; // All Saturday UTC
  if (day === 5 && hour >= 22) return true; // Friday after 22:00 UTC
  if (day === 0 && hour < 22) return true; // Sunday before 22:00 UTC
  return false;
}

function formatHourInLocalTz(utcHour: number): string {
  const d = new Date();
  d.setUTCHours(utcHour, 0, 0, 0);
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export function getMarketSessionsStatus(now: Date): {
  isWeekendClosed: boolean;
  sessions: MarketSessionInfo[];
} {
  const weekend = isForexWeekend(now);
  const utcHour = now.getUTCHours() + now.getUTCMinutes() / 60;

  const isInRange = (start: number, end: number) => {
    if (weekend) return false;
    if (start < end) return utcHour >= start && utcHour < end;
    return utcHour >= start || utcHour < end;
  };

  const sessions: MarketSessionInfo[] = [
    {
      id: 'asia',
      name: 'Asya Seansı',
      city: 'Tokyo / Sidney',
      openUtc: 0,
      closeUtc: 9,
      isOpen: isInRange(0, 9),
      localHoursText: `${formatHourInLocalTz(0)} – ${formatHourInLocalTz(9)}`,
      accent: 'sky',
    },
    {
      id: 'london',
      name: 'Londra Seansı',
      city: 'Avrupa Açılışı',
      openUtc: 8,
      closeUtc: 17,
      isOpen: isInRange(8, 17),
      localHoursText: `${formatHourInLocalTz(8)} – ${formatHourInLocalTz(17)}`,
      accent: 'amber',
    },
    {
      id: 'newyork',
      name: 'New York Seansı',
      city: 'ABD Piyasası',
      openUtc: 13,
      closeUtc: 22,
      isOpen: isInRange(13, 22),
      localHoursText: `${formatHourInLocalTz(13)} – ${formatHourInLocalTz(22)}`,
      accent: 'emerald',
    },
    {
      id: 'overlap',
      name: 'Londra–NY Çakışma',
      city: 'En Yüksek Hacim',
      openUtc: 13,
      closeUtc: 17,
      isOpen: isInRange(13, 17),
      localHoursText: `${formatHourInLocalTz(13)} – ${formatHourInLocalTz(17)}`,
      accent: 'violet',
    },
  ];

  return { isWeekendClosed: weekend, sessions };
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}g ${pad(hours)}s ${pad(minutes)}dk`;
  }
  return `${pad(hours)}s ${pad(minutes)}dk ${pad(seconds)}sn`;
}
