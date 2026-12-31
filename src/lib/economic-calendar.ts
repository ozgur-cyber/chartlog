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
  actualNum?: number | null;
  forecastNum?: number | null;
  previousNum?: number | null;
  period?: string;
  source?: string;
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
    pattern: /non-?\s*farm\s*(employment change|payrolls)/i,
    tr: 'Tarım Dışı İstihdam (NFP)',
    note: 'Beklentiden yüksek gelirse USD güçlenir; XAUUSD, EURUSD ve endekslerde sert volatilite yaratır.',
  },
  {
    pattern: /adp non-?\s*farm|adp (weekly )?employment change/i,
    tr: 'ADP Özel Sektör İstihdam Değişimi',
    note: 'NFP öncesi öncü istihdam verisidir; beklenti üstü veri USD için pozitif algılanır.',
  },
  {
    pattern: /core pce price index/i,
    tr: 'Çekirdek PCE Fiyat Endeksi (Fed Enflasyon)',
    note: 'Fed’in en yakından izlediği enflasyon verisidir. Yüksek gelmesi faiz indirimi beklentisini azaltır ve USD’yi destekler.',
  },
  {
    pattern: /pce price index/i,
    tr: 'PCE Fiyat Endeksi',
    note: 'ABD kişisel tüketim harcamaları enflasyon verisidir.',
  },
  {
    pattern: /core cpi|core inflation rate/i,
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
    pattern: /\bcpi\b|inflation rate/i,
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
    pattern: /fomc statement|federal funds rate|fed interest rate/i,
    tr: 'FOMC Faiz Kararı ve Açıklaması',
    note: 'Piyasanın en kritik olayıdır. Karar ve metindeki ton tüm USD, Altın, Kripto ve endekslerde sert hareket yaratır.',
  },
  {
    pattern: /fomc press conference/i,
    tr: 'FOMC Basın Toplantısı (Fed Başkanı)',
    note: 'Soru-cevap sırasındaki şahin/güvercin mesajlar yönü aniden tersine çevirebilir.',
  },
  {
    pattern: /fomc (meeting )?minutes/i,
    tr: 'FOMC Toplantı Tutanakları',
    note: 'Fed üyelerinin faiz patikasına dair görüş ayrılıklarını gösterir.',
  },
  {
    pattern: /fed chair powell speaks/i,
    tr: 'Fed Başkanı Powell Konuşması',
    note: 'Faiz ve enflasyon vurguları USD ve Altın’da ani iğneler oluşturabilir.',
  },
  {
    pattern: /initial jobless claims|unemployment claims/i,
    tr: 'Haftalık İşsizlik Maaşı Başvuruları',
    note: 'Beklentiden düşük başvuru güçlü işgücü piyasası anlamına gelir ve USD’yi destekler.',
  },
  {
    pattern: /continuing jobless claims/i,
    tr: 'Devam Eden İşsizlik Başvuruları',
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
    pattern: /gdp price index/i,
    tr: 'GSYH Fiyat Endeksi',
    note: 'Ekonomideki genel fiyat baskısını ölçen çeyreklik deflatördür.',
  },
  {
    pattern: /gdp growth rate|advance gdp|prelim gdp|final gdp|\bgdp\b/i,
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
    pattern: /manufacturing pmi/i,
    tr: 'İmalat PMI',
    note: '50 üzeri değerler sektörel genişlemeye işaret eder.',
  },
  {
    pattern: /services pmi/i,
    tr: 'Hizmet PMI',
    note: 'Hizmet sektöründeki aktivite hızını ölçer.',
  },
  {
    pattern: /michigan consumer sentiment/i,
    tr: 'Michigan Tüketici Güveni',
    note: 'ABD tüketicisinin güven ve enflasyon beklentisini ölçen önemli göstergedir.',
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
    pattern: /core durable goods orders|durable goods orders ex/i,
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
    note: 'ABD tüketici harcamalarının aylık değişimini gösterir; GSYH için öncü göstergedir.',
  },
  {
    pattern: /goods trade balance|balance of trade|trade balance/i,
    tr: 'Dış Ticaret Dengesi',
    note: 'İhracat ile ithalat arasındaki farkı ölçer; açığın daralması para birimini destekler.',
  },
  {
    pattern: /retail inventories/i,
    tr: 'Perakende Stokları',
  },
  {
    pattern: /wholesale inventories/i,
    tr: 'Toptan Satış Stokları',
  },
  {
    pattern: /dallas fed manufacturing/i,
    tr: 'Dallas Fed İmalat Endeksi',
  },
  {
    pattern: /chicago pmi/i,
    tr: 'Chicago PMI',
  },
  {
    pattern: /case-?shiller.*home price/i,
    tr: 'S&P/Case-Shiller Konut Fiyat Endeksi',
  },
  {
    pattern: /pending home sales/i,
    tr: 'Askıdaki Konut Satışları',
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
    pattern: /api crude oil stock/i,
    tr: 'API Haftalık Ham Petrol Stokları',
    note: 'Enerji piyasaları ve WTI/Brent petrol fiyatlarında kısa vadeli hareketlilik yaratabilir.',
  },
  {
    pattern: /eia crude oil|crude oil inventories|crude oil stocks/i,
    tr: 'EIA Ham Petrol Stokları',
    note: 'Beklentiden fazla stok artışı petrol (WTI/Brent) fiyatları üzerinde baskı yaratabilir.',
  },
  {
    pattern: /natural gas storage|natural gas stocks/i,
    tr: 'Doğal Gaz Stokları',
  },
  {
    pattern: /jolts job openings/i,
    tr: 'JOLTS Açık İş Pozisyonları',
    note: 'İşgücü talebini ölçer; yüksek veri sıkı istihdam piyasası olarak USD’yi destekler.',
  },
  {
    pattern: /mba.*mortgage|mba.*rate|mba.*applications/i,
    tr: 'MBA Mortgage Başvuruları / Faizi',
  },
  {
    pattern: /monetary policy meeting minutes/i,
    tr: 'Para Politikası Toplantı Tutanakları',
  },
  {
    pattern: /boj .*speaks/i,
    tr: 'Japonya Merkez Bankası (BOJ) Konuşması',
    note: 'Faiz ve yen müdahalesi sinyalleri USDJPY’de sert hareket yaratabilir.',
  },
  {
    pattern: /ecb press conference|ecb interest rate|main refinancing rate/i,
    tr: 'ECB Faiz Kararı / Basın Toplantısı',
    note: 'Euro Bölgesi para politikası kararı; EUR paritelerinde yüksek volatilite oluşturur.',
  },
  {
    pattern: /bank holiday/i,
    tr: 'Resmi Tatil (Bankalar Kapalı)',
    note: 'İlgili piyasada likidite düşük olabilir; ani spread açılmalarına dikkat edin.',
  },
  {
    pattern: /housing starts/i,
    tr: 'Konut Başlangıçları',
  },
  {
    pattern: /building permits/i,
    tr: 'İnşaat İzinleri',
  },
  {
    pattern: /factory orders/i,
    tr: 'Fabrika Siparişleri',
  },
  {
    pattern: /total vehicle sales|domestic vehicle sales/i,
    tr: 'Toplam Araç Satışları',
  },
  {
    pattern: /car sales/i,
    tr: 'Otomobil Satışları',
  },
  {
    pattern: /truck sales/i,
    tr: 'Kamyon / Ticari Araç Satışları',
  },
  {
    pattern: /overall comprehensive risk/i,
    tr: 'Genel Kapsamlı Risk Endeksi',
  },
  {
    pattern: /wholesale inventories/i,
    tr: 'Toptan Stoklar',
  },
  {
    pattern: /business inventories/i,
    tr: 'İşletme Stokları',
  },
  {
    pattern: /construction spending/i,
    tr: 'İnşaat Harcamaları',
  },
  {
    pattern: /consumer credit/i,
    tr: 'Tüketici Kredileri',
  },
  {
    pattern: /industrial production/i,
    tr: 'Sanayi Üretimi',
  },
  {
    pattern: /capacity utilization/i,
    tr: 'Kapasite Kullanım Oranı',
  },
  {
    pattern: /import prices/i,
    tr: 'İthalat Fiyat Endeksi',
  },
  {
    pattern: /export prices/i,
    tr: 'İhracat Fiyat Endeksi',
  },
  {
    pattern: /challenger job cuts/i,
    tr: 'Challenger İşten Çıkarma Verisi',
  },
  {
    pattern: /continuing jobless claims/i,
    tr: 'Devam Eden İşsizlik Başvuruları',
  },
  {
    pattern: /jobless claims 4-?week/i,
    tr: 'İşsizlik Başvuruları 4 Haftalık Ort.',
  },
  {
    pattern: /average hourly earnings/i,
    tr: 'Ortalama Saatlik Kazançlar',
    note: 'Ücret enflasyonunu yansıtır; beklenti üstü veri Fed için şahin sinyal sayılır.',
  },
  {
    pattern: /labor force participation/i,
    tr: 'İşgücüne Katılım Oranı',
  },
  {
    pattern: /baker hughes.*oil rig/i,
    tr: 'Baker Hughes Petrol Kule Sayısı',
  },
  {
    pattern: /baker hughes.*total rig/i,
    tr: 'Baker Hughes Toplam Kule Sayısı',
  },
  {
    pattern: /cftc.*net positions/i,
    tr: 'CFTC Spekülatif Net Pozisyonlar',
  },
  {
    pattern: /redbook/i,
    tr: 'Redbook Perakende Satış Endeksi',
  },
  {
    pattern: /nfib business optimism/i,
    tr: 'NFIB Küçük İşletme İyimserlik Endeksi',
  },
  {
    pattern: /fed balance sheet/i,
    tr: 'Fed Bilanço Büyüklüğü',
  },
  {
    pattern: /monthly budget statement|federal budget/i,
    tr: 'ABD Federal Bütçe Dengesi',
  },
  {
    pattern: /\b(\d+)-?(week|month|year)\s*(bill|note|bond)\s*auction/i,
    tr: 'ABD Hazine Tahvil İhalesi',
  },
  {
    pattern: /s&p global manufacturing pmi/i,
    tr: 'S&P Global İmalat PMI',
  },
  {
    pattern: /s&p global services pmi/i,
    tr: 'S&P Global Hizmet PMI',
  },
  {
    pattern: /s&p global composite pmi/i,
    tr: 'S&P Global Bileşik PMI',
  },
];

export function translateEvent(title: string): { trTitle: string; note?: string; period?: string } {
  let period: string | undefined;
  if (/\b(m\/m|mom)\b/i.test(title)) period = 'Aylık';
  else if (/\b(q\/q|qoq)\b/i.test(title)) period = 'Çeyreklik';
  else if (/\b(y\/y|yoy)\b/i.test(title)) period = 'Yıllık';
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
  id: 'sydney' | 'tokyo' | 'london' | 'newyork';
  name: string;
  flag: string;
  city: string;
  timeZone: string;
  tzAbbr: string;
  cityClockText: string;
  localHoursText: string;
  cityHoursText: string;
  pairsHint: string;
  isOpen: boolean;
  progressPercent: number;
  countdownLabel: string;
  openUtcMin: number;
  closeUtcMin: number;
}

export interface SessionOverlapInfo {
  id: 'london-ny' | 'tokyo-london' | 'sydney-tokyo';
  name: string;
  shortName: string;
  volumeNote: string;
  localHoursText: string;
  isOpen: boolean;
}

export interface MarketSessionsState {
  isWeekendClosed: boolean;
  weekendReopenText: string | null;
  sessions: MarketSessionInfo[];
  overlaps: SessionOverlapInfo[];
  activeOverlap: SessionOverlapInfo | null;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

interface ZonedParts {
  weekdayIdx: number;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '0';
  const weekdayStr = get('weekday');

  return {
    weekdayIdx: WEEKDAY_MAP[weekdayStr] ?? 0,
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    second: Number(get('second')),
  };
}

function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const p = getZonedParts(date, timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtcMs - date.getTime()) / 60000);
}

function getTimeZoneShortName(date: Date, timeZone: string, offsetMin: number): string {
  if (timeZone === 'Australia/Sydney') return offsetMin >= 660 ? 'AEDT' : 'AEST';
  if (timeZone === 'Asia/Tokyo') return 'JST';
  if (timeZone === 'Europe/London') return offsetMin >= 60 ? 'BST' : 'GMT';
  if (timeZone === 'America/New_York') return offsetMin >= -240 ? 'EDT' : 'EST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || '';
  } catch {
    return '';
  }
}

function modDay(minutes: number): number {
  return ((minutes % 1440) + 1440) % 1440;
}

function formatMinuteOfDay(totalMinutes: number): string {
  const m = modDay(Math.round(totalMinutes));
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatShortDuration(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d}g ${h}s ${m}dk`;
  if (h > 0) return `${h}s ${String(m).padStart(2, '0')}dk`;
  return `${m}dk`;
}

/**
 * Global Forex Market Weekend Rule (Interbank / BabyPips / ForexFactory standard):
 * Opens Sunday 17:00 America/New_York, closes Friday 17:00 America/New_York.
 */
function getForexWeekendState(now: Date): { isClosed: boolean; minutesToReopen: number | null } {
  const ny = getZonedParts(now, 'America/New_York');
  const nyMinOfDay = ny.hour * 60 + ny.minute;
  const closeAt = 17 * 60; // 17:00 NY

  if (ny.weekdayIdx === 5 && nyMinOfDay >= closeAt) {
    // Friday >= 17:00 NY -> Sunday 17:00 NY (48h from Friday 17:00)
    const elapsed = nyMinOfDay - closeAt;
    return { isClosed: true, minutesToReopen: 48 * 60 - elapsed };
  }
  if (ny.weekdayIdx === 6) {
    // Saturday NY -> remaining today + Sunday until 17:00 NY
    const remainingSat = 1440 - nyMinOfDay;
    return { isClosed: true, minutesToReopen: remainingSat + closeAt };
  }
  if (ny.weekdayIdx === 0 && nyMinOfDay < closeAt) {
    // Sunday before 17:00 NY
    return { isClosed: true, minutesToReopen: closeAt - nyMinOfDay };
  }
  return { isClosed: false, minutesToReopen: null };
}

interface SessionSpec {
  id: MarketSessionInfo['id'];
  name: string;
  flag: string;
  city: string;
  timeZone: string;
  openLocalHour: number;
  closeLocalHour: number;
  pairsHint: string;
}

// Official industry-standard Forex local session hours (DST auto-adjusts via IANA timeZone)
const SESSION_SPECS: SessionSpec[] = [
  {
    id: 'sydney',
    name: 'Sidney',
    flag: '🇦🇺',
    city: 'Pasifik Açılışı',
    timeZone: 'Australia/Sydney',
    openLocalHour: 8,
    closeLocalHour: 17,
    pairsHint: 'AUD, NZD',
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    flag: '🇯🇵',
    city: 'Asya Seansı',
    timeZone: 'Asia/Tokyo',
    openLocalHour: 9,
    closeLocalHour: 18,
    pairsHint: 'JPY, Altın',
  },
  {
    id: 'london',
    name: 'Londra',
    flag: '🇬🇧',
    city: 'Avrupa / En Büyük',
    timeZone: 'Europe/London',
    openLocalHour: 8,
    closeLocalHour: 17,
    pairsHint: 'EUR, GBP, XAU',
  },
  {
    id: 'newyork',
    name: 'New York',
    flag: '🇺🇸',
    city: 'ABD / Haber Seansı',
    timeZone: 'America/New_York',
    openLocalHour: 8,
    closeLocalHour: 17,
    pairsHint: 'USD, XAU, NAS100',
  },
];

function computeOverlapUtcRange(
  aOpen: number,
  aClose: number,
  bOpen: number,
  bClose: number
): { startUtc: number; endUtc: number } | null {
  // Represent intervals on [0, 2880) to handle wrap-around cleanly (e.g. Sydney 21:00–06:00 UTC)
  const expand = (o: number, c: number): Array<[number, number]> => {
    if (o < c) {
      return [
        [o, c],
        [o + 1440, c + 1440],
      ];
    }
    return [
      [o, c + 1440],
      [o + 1440, c + 2880],
    ];
  };

  for (const [s1, e1] of expand(aOpen, aClose)) {
    for (const [s2, e2] of expand(bOpen, bClose)) {
      const start = Math.max(s1, s2);
      const end = Math.min(e1, e2);
      if (end > start) {
        return { startUtc: modDay(start), endUtc: modDay(end) };
      }
    }
  }
  return null;
}

export function getMarketSessionsStatus(
  now: Date,
  displayTimeZone?: string
): MarketSessionsState {
  const userTz =
    displayTimeZone ||
    (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
      } catch {
        return 'Europe/Istanbul';
      }
    })();

  const userOffsetMin = getTimeZoneOffsetMinutes(now, userTz);
  const weekend = getForexWeekendState(now);
  const nyNow = getZonedParts(now, 'America/New_York');
  // Minutes until Sunday 17:00 NY reopen when today is Friday before 17:00 NY
  const fridayMinutesUntilSundayReopen =
    nyNow.weekdayIdx === 5 && nyNow.hour * 60 + nyNow.minute < 17 * 60
      ? 17 * 60 - (nyNow.hour * 60 + nyNow.minute) + 48 * 60
      : null;

  const sessions: MarketSessionInfo[] = SESSION_SPECS.map((spec) => {
    const cityParts = getZonedParts(now, spec.timeZone);
    const cityOffsetMin = getTimeZoneOffsetMinutes(now, spec.timeZone);
    const tzAbbr = getTimeZoneShortName(now, spec.timeZone, cityOffsetMin);

    const openLocalMin = spec.openLocalHour * 60;
    const closeLocalMin = spec.closeLocalHour * 60;
    const cityMinOfDay = cityParts.hour * 60 + cityParts.minute;
    const isWeekdayInCity = cityParts.weekdayIdx >= 1 && cityParts.weekdayIdx <= 5;

    const isOpen =
      !weekend.isClosed &&
      isWeekdayInCity &&
      cityMinOfDay >= openLocalMin &&
      cityMinOfDay < closeLocalMin;

    const openUtcMin = modDay(openLocalMin - cityOffsetMin);
    const closeUtcMin = modDay(closeLocalMin - cityOffsetMin);

    const openUserMin = modDay(openUtcMin + userOffsetMin);
    const closeUserMin = modDay(closeUtcMin + userOffsetMin);

    const totalSpan = closeLocalMin - openLocalMin;
    const progressPercent = isOpen
      ? Math.max(0, Math.min(100, Math.round(((cityMinOfDay - openLocalMin) / totalSpan) * 100)))
      : 0;

    let countdownLabel = '';
    if (isOpen) {
      countdownLabel = `Kapanışa ${formatShortDuration(closeLocalMin - cityMinOfDay)}`;
    } else if (weekend.isClosed && weekend.minutesToReopen !== null) {
      countdownLabel = `Piyasa açılışı: ${formatShortDuration(weekend.minutesToReopen)}`;
    } else {
      // Compute next weekday opening in city's local time
      let daysAhead = 0;
      if (cityParts.weekdayIdx === 6) {
        daysAhead = 2; // Sat -> Mon
      } else if (cityParts.weekdayIdx === 0) {
        daysAhead = 1; // Sun -> Mon
      } else if (cityMinOfDay >= closeLocalMin) {
        daysAhead = cityParts.weekdayIdx === 5 ? 3 : 1; // Fri evening -> Mon, else tomorrow
      }
      let minsUntilOpen = daysAhead * 1440 + (openLocalMin - cityMinOfDay);
      if (
        fridayMinutesUntilSundayReopen !== null &&
        (cityParts.weekdayIdx === 6 ||
          (cityParts.weekdayIdx === 5 && cityMinOfDay >= closeLocalMin))
      ) {
        minsUntilOpen = Math.max(minsUntilOpen, fridayMinutesUntilSundayReopen);
      }
      countdownLabel = `Açılışa ${formatShortDuration(minsUntilOpen)}`;
    }

    const pad = (n: number) => String(n).padStart(2, '0');
    const cityClockText = `${pad(cityParts.hour)}:${pad(cityParts.minute)}`;

    return {
      id: spec.id,
      name: spec.name,
      flag: spec.flag,
      city: spec.city,
      timeZone: spec.timeZone,
      tzAbbr,
      cityClockText,
      localHoursText: `${formatMinuteOfDay(openUserMin)} – ${formatMinuteOfDay(closeUserMin)}`,
      cityHoursText: `${pad(spec.openLocalHour)}:00 – ${pad(spec.closeLocalHour)}:00`,
      pairsHint: spec.pairsHint,
      isOpen,
      progressPercent,
      countdownLabel,
      openUtcMin,
      closeUtcMin,
    };
  });

  const byId = Object.fromEntries(sessions.map((s) => [s.id, s])) as Record<
    MarketSessionInfo['id'],
    MarketSessionInfo
  >;

  const buildOverlap = (
    id: SessionOverlapInfo['id'],
    name: string,
    shortName: string,
    volumeNote: string,
    a: MarketSessionInfo,
    b: MarketSessionInfo
  ): SessionOverlapInfo | null => {
    const range = computeOverlapUtcRange(a.openUtcMin, a.closeUtcMin, b.openUtcMin, b.closeUtcMin);
    if (!range) return null;
    const startUser = modDay(range.startUtc + userOffsetMin);
    const endUser = modDay(range.endUtc + userOffsetMin);
    return {
      id,
      name,
      shortName,
      volumeNote,
      localHoursText: `${formatMinuteOfDay(startUser)} – ${formatMinuteOfDay(endUser)}`,
      isOpen: !weekend.isClosed && a.isOpen && b.isOpen,
    };
  };

  const overlaps = [
    buildOverlap(
      'london-ny',
      'Londra–New York Çakışması',
      'Londra–NY',
      'En yüksek likidite (%60–70 günlük hacim)',
      byId.london,
      byId.newyork
    ),
    buildOverlap(
      'tokyo-london',
      'Tokyo–Londra Çakışması',
      'Tokyo–Londra',
      'Avrupa açılış kırılımları',
      byId.tokyo,
      byId.london
    ),
    buildOverlap(
      'sydney-tokyo',
      'Sidney–Tokyo Çakışması',
      'Sidney–Tokyo',
      'Asya seansı aktif aralığı',
      byId.sydney,
      byId.tokyo
    ),
  ].filter((x): x is SessionOverlapInfo => Boolean(x));

  const activeOverlap = overlaps.find((o) => o.isOpen) || null;

  return {
    isWeekendClosed: weekend.isClosed,
    weekendReopenText:
      weekend.isClosed && weekend.minutesToReopen !== null
        ? `Forex açılışına ${formatShortDuration(weekend.minutesToReopen)}`
        : null,
    sessions,
    overlaps,
    activeOverlap,
  };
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
