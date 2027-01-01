export type MarketType =
  | 'crypto'
  | 'forex'
  | 'us_stocks'
  | 'commodities'
  | 'indices';

export type TradeDirection = 'long' | 'short';

export type TradeStatus = 'open' | 'closed';

export type TradeBias = 'bullish' | 'bearish' | 'neutral';

export type AccountType =
  | 'crypto'
  | 'forex'
  | 'stocks'
  | 'prop_firm'
  | 'futures'
  | 'demo'
  | 'other';

export type TagCategory = 'strategy' | 'emotion' | 'mistake';

export type PlaybookRuleCategory = 'entry' | 'risk' | 'exit' | 'psychology';

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  email: string;
  avatarUrl?: string | null;
  emailVerified?: boolean;
  defaultAccountId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TradingAccount {
  id: string;
  name: string;
  type: AccountType;
  initialBalance: number;
  timezone: string;
  broker?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Trade {
  id: string;
  accountId: string;
  market: MarketType;
  symbol: string;
  direction: TradeDirection;
  status: TradeStatus;
  entryDate: string; // ISO string
  exitDate: string | null; // ISO string or null if open
  entryPrice: number;
  exitPrice: number | null;
  quantity: number;
  commission: number; // USD
  stopLoss: number | null;
  takeProfit: number | null;
  netPnl: number; // USD
  pnlPercent: number; // %
  riskReward: number | null; // Realized or Planned R:R
  plannedRR?: number | null;
  strategy: string;
  emotions: string[];
  mistakes: string[];
  preTradeNotes: string;
  postTradeNotes: string;
  preBias?: TradeBias | null;
  postBias?: TradeBias | null;
  preBiasNote?: string;
  postBiasNote?: string;
  screenshotUrl: string | null;
  screenshotPath: string | null;
  playbookId: string | null;
  checkedRuleIds: string[];
  ruleComplianceScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export type TradeInput = Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>;

export interface CustomTag {
  id: string;
  category: TagCategory;
  name: string;
  color: string;
  description?: string;
  createdAt: string;
}

export interface PlaybookRule {
  id: string;
  text: string;
  category: PlaybookRuleCategory;
}

export interface Playbook {
  id: string;
  name: string;
  description: string;
  market: 'all' | MarketType;
  rules: PlaybookRule[];
  createdAt: string;
  updatedAt: string;
}

export interface TradeFilterState {
  search: string;
  accountId: string; // 'all' or accountId
  market: 'all' | MarketType;
  direction: 'all' | TradeDirection;
  status: 'all' | TradeStatus;
  outcome: 'all' | 'win' | 'loss' | 'breakeven';
  strategy: string; // 'all' or name
  emotion: string; // 'all' or name
  dateFrom: string;
  dateTo: string;
  sortBy: 'entryDate' | 'netPnl' | 'pnlPercent' | 'symbol' | 'riskReward';
  sortDir: 'asc' | 'desc';
}

export interface DashboardMetrics {
  totalNetPnl: number;
  totalReturnPercent: number;
  winRate: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  avgRR: number;
  maxDrawdownUsd: number;
  maxDrawdownPercent: number;
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  grossProfit: number;
  grossLoss: number;
  totalCommission: number;
  avgComplianceScore: number | null;
  bestTrade: Trade | null;
  worstTrade: Trade | null;
  currentStreak: { type: 'win' | 'loss' | 'none'; count: number };
}

export const MARKET_LABELS: Record<MarketType, string> = {
  crypto: 'Kripto',
  forex: 'Forex',
  us_stocks: 'ABD Borsası',
  commodities: 'Emtia',
  indices: 'Endeks / Vadeli',
};

export const BIAS_LABELS: Record<TradeBias, string> = {
  bullish: 'Yükseliş (Bullish)',
  bearish: 'Düşüş (Bearish)',
  neutral: 'Yatay / Nötr',
};

export const BIAS_SHORT_LABELS: Record<TradeBias, string> = {
  bullish: 'Bullish',
  bearish: 'Bearish',
  neutral: 'Nötr',
};

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  crypto: 'Kripto Hesabı',
  forex: 'Forex Hesabı',
  stocks: 'ABD Hisse Hesabı',
  prop_firm: 'Prop Firm',
  futures: 'Vadeli / Endeks',
  demo: 'Demo Hesap',
  other: 'Diğer',
};

export const PLAYBOOK_RULE_CATEGORY_LABELS: Record<PlaybookRuleCategory, string> = {
  entry: 'Giriş Koşulu',
  risk: 'Risk Yönetimi',
  exit: 'Çıkış / Kâr Al',
  psychology: 'Psikoloji & Disiplin',
};

export const TIMEZONE_OPTIONS = [
  { value: 'Europe/Istanbul', label: 'İstanbul (UTC+3)' },
  { value: 'America/New_York', label: 'New York (EST/EDT)' },
  { value: 'Europe/London', label: 'Londra (GMT/BST)' },
  { value: 'UTC', label: 'UTC (Evrensel)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { value: 'America/Chicago', label: 'Chicago (CST/CDT)' },
];

export const DEFAULT_TAGS: Omit<CustomTag, 'id' | 'createdAt'>[] = [
  // Strategies
  { category: 'strategy', name: 'Breakout', color: '#10b981', description: 'Kırılım ve momentum devam stratejisi' },
  { category: 'strategy', name: 'Scalp', color: '#0ea5e9', description: 'Kısa zaman diliminde hızlı giriş-çıkış' },
  { category: 'strategy', name: 'Swing', color: '#f59e0b', description: 'Çok günlük trend ve yapı takibi' },
  { category: 'strategy', name: 'Destek/Direnç', color: '#14b8a6', description: 'Ana yatay seviyelerden tepki işlemi' },
  { category: 'strategy', name: 'Likidite Süpürme', color: '#06b6d4', description: 'Stop avı sonrası yön değişimi' },
  { category: 'strategy', name: 'Trend Takibi', color: '#22c55e', description: 'Yapısal geri çekilmeden trende katılım' },
  // Emotions
  { category: 'emotion', name: 'Planlı', color: '#10b981', description: 'Kurallara tam uyumlu, sakin yürütme' },
  { category: 'emotion', name: 'Sabırlı', color: '#14b8a6', description: 'Onay bekleyerek doğru bölgeden giriş' },
  { category: 'emotion', name: 'Özgüvenli', color: '#0ea5e9', description: 'Analize ve risk yönetimine güven' },
  { category: 'emotion', name: 'FOMO', color: '#f59e0b', description: 'Fırsatı kaçırma korkusuyla geç giriş' },
  { category: 'emotion', name: 'İntikam İşlemi', color: '#f43f5e', description: 'Kayıp sonrası duygusal telafi arayışı' },
  { category: 'emotion', name: 'Stresli', color: '#ef4444', description: 'Pozisyon büyüklüğü veya belirsizlik kaynaklı gerginlik' },
  { category: 'emotion', name: 'Tereddütlü', color: '#eab308', description: 'Kararsızlık ve erken çıkış eğilimi' },
  // Mistakes
  { category: 'mistake', name: 'Stop Taşıma', color: '#f43f5e', description: 'Zarar kes seviyesini genişletme' },
  { category: 'mistake', name: 'Erken Çıkış', color: '#f59e0b', description: 'Hedefe ulaşmadan kârda pozisyonu kapatma' },
  { category: 'mistake', name: 'Aşırı Kaldıraç', color: '#ef4444', description: 'Planlanan risk yüzdesinin üzerine çıkma' },
  { category: 'mistake', name: 'Onaysız Giriş', color: '#fb923c', description: 'Playbook kuralları oluşmadan pozisyon açma' },
  { category: 'mistake', name: 'Haber Öncesi İşlem', color: '#eab308', description: 'Yüksek volatiliteli makro veri öncesi gereksiz risk' },
];
