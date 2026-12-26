import { supabase } from './client';
import { createScreenshotSignedUrls } from './storage';
import type {
  AccountType,
  CustomTag,
  MarketType,
  Playbook,
  PlaybookRule,
  TagCategory,
  Trade,
  TradeBias,
  TradeDirection,
  TradeInput,
  TradeStatus,
  TradingAccount,
} from '@/types';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase bağlantısı yapılandırılmamış.');
  return supabase;
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function clampString(value: string | null | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

// ============================================================================
// ROW TYPES & MAPPERS
// ============================================================================

interface AccountRow {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  initial_balance: string | number;
  timezone: string;
  broker: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface TradeRow {
  id: string;
  user_id: string;
  account_id: string;
  market: MarketType;
  symbol: string;
  direction: TradeDirection;
  status: TradeStatus;
  entry_date: string;
  exit_date: string | null;
  entry_price: string | number;
  exit_price: string | number | null;
  quantity: string | number;
  commission: string | number;
  stop_loss: string | number | null;
  take_profit: string | number | null;
  net_pnl: string | number;
  pnl_percent: string | number;
  risk_reward: string | number | null;
  planned_rr: string | number | null;
  strategy: string;
  emotions: string[] | null;
  mistakes: string[] | null;
  pre_trade_notes: string;
  post_trade_notes: string;
  pre_bias: TradeBias | null;
  post_bias: TradeBias | null;
  pre_bias_note: string | null;
  post_bias_note: string | null;
  screenshot_url: string | null;
  screenshot_path: string | null;
  playbook_id: string | null;
  checked_rule_ids: string[] | null;
  rule_compliance_score: number | null;
  created_at: string;
  updated_at: string;
}

interface TagRow {
  id: string;
  user_id: string;
  category: TagCategory;
  name: string;
  color: string;
  description: string;
  created_at: string;
}

interface PlaybookRow {
  id: string;
  user_id: string;
  name: string;
  description: string;
  market: 'all' | MarketType;
  rules: PlaybookRule[] | null;
  created_at: string;
  updated_at: string;
}

function mapAccountRow(row: AccountRow): TradingAccount {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    initialBalance: toNumber(row.initial_balance, 0),
    timezone: row.timezone || 'Europe/Istanbul',
    broker: row.broker || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTradeRow(row: TradeRow, hydratedSignedUrl?: string): Trade {
  return {
    id: row.id,
    accountId: row.account_id,
    market: row.market,
    symbol: row.symbol,
    direction: row.direction,
    status: row.status,
    entryDate: row.entry_date,
    exitDate: row.exit_date ?? null,
    entryPrice: toNumber(row.entry_price, 0),
    exitPrice: toNullableNumber(row.exit_price),
    quantity: toNumber(row.quantity, 0),
    commission: toNumber(row.commission, 0),
    stopLoss: toNullableNumber(row.stop_loss),
    takeProfit: toNullableNumber(row.take_profit),
    netPnl: toNumber(row.net_pnl, 0),
    pnlPercent: toNumber(row.pnl_percent, 0),
    riskReward: toNullableNumber(row.risk_reward),
    plannedRR: toNullableNumber(row.planned_rr),
    strategy: row.strategy || '',
    emotions: Array.isArray(row.emotions) ? row.emotions : [],
    mistakes: Array.isArray(row.mistakes) ? row.mistakes : [],
    preTradeNotes: row.pre_trade_notes || '',
    postTradeNotes: row.post_trade_notes || '',
    preBias: row.pre_bias ?? null,
    postBias: row.post_bias ?? null,
    preBiasNote: row.pre_bias_note || '',
    postBiasNote: row.post_bias_note || '',
    screenshotUrl: hydratedSignedUrl ?? row.screenshot_url ?? null,
    screenshotPath: row.screenshot_path ?? null,
    playbookId: row.playbook_id ?? null,
    checkedRuleIds: Array.isArray(row.checked_rule_ids) ? row.checked_rule_ids : [],
    ruleComplianceScore: toNullableNumber(row.rule_compliance_score),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTagRow(row: TagRow): CustomTag {
  return {
    id: row.id,
    category: row.category,
    name: row.name,
    color: row.color,
    description: row.description || '',
    createdAt: row.created_at,
  };
}

function mapPlaybookRow(row: PlaybookRow): Playbook {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    market: row.market,
    rules: Array.isArray(row.rules) ? row.rules : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildTradeInsertRow(uid: string, data: TradeInput) {
  const screenshotPath = data.screenshotPath ? data.screenshotPath.slice(0, 512) : null;
  return {
    user_id: uid,
    account_id: data.accountId,
    market: data.market,
    symbol: clampString(data.symbol, 30).toUpperCase(),
    direction: data.direction,
    status: data.status,
    entry_date: data.entryDate,
    exit_date: data.exitDate ?? null,
    entry_price: toNumber(data.entryPrice, 0),
    exit_price: toNullableNumber(data.exitPrice),
    quantity: toNumber(data.quantity, 0),
    commission: Math.max(0, toNumber(data.commission, 0)),
    stop_loss: toNullableNumber(data.stopLoss),
    take_profit: toNullableNumber(data.takeProfit),
    net_pnl: toNumber(data.netPnl, 0),
    pnl_percent: toNumber(data.pnlPercent, 0),
    risk_reward: toNullableNumber(data.riskReward),
    planned_rr: toNullableNumber(data.plannedRR),
    strategy: clampString(data.strategy, 80),
    emotions: (data.emotions ?? []).slice(0, 20),
    mistakes: (data.mistakes ?? []).slice(0, 20),
    pre_trade_notes: clampString(data.preTradeNotes, 5000),
    post_trade_notes: clampString(data.postTradeNotes, 5000),
    pre_bias: data.preBias ?? null,
    post_bias: data.postBias ?? null,
    pre_bias_note: clampString(data.preBiasNote, 500),
    post_bias_note: clampString(data.postBiasNote, 500),
    screenshot_url: screenshotPath
      ? null
      : data.screenshotUrl
        ? data.screenshotUrl.slice(0, 2048)
        : null,
    screenshot_path: screenshotPath,
    playbook_id: data.playbookId || null,
    checked_rule_ids: (data.checkedRuleIds ?? []).slice(0, 50),
    rule_compliance_score:
      data.ruleComplianceScore === null || data.ruleComplianceScore === undefined
        ? null
        : Math.max(0, Math.min(100, Math.round(Number(data.ruleComplianceScore)))),
  };
}

// ============================================================================
// ACCOUNTS / PORTFOLIOS
// ============================================================================

export async function getAccounts(uid: string): Promise<TradingAccount[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('chartlog_accounts')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data as AccountRow[]).map(mapAccountRow);
}

export const fetchAccounts = getAccounts;

export async function createAccount(
  uid: string,
  data: Omit<TradingAccount, 'id' | 'createdAt' | 'updatedAt'>
): Promise<TradingAccount> {
  const client = requireSupabase();
  const { data: created, error } = await client
    .from('chartlog_accounts')
    .insert({
      user_id: uid,
      name: clampString(data.name, 80),
      type: data.type,
      initial_balance: Math.max(0, toNumber(data.initialBalance, 0)),
      timezone: clampString(data.timezone || 'Europe/Istanbul', 60),
      broker: clampString(data.broker, 80),
      notes: clampString(data.notes, 1000),
    })
    .select('*')
    .single<AccountRow>();

  if (error || !created) throw error || new Error('Portföy oluşturulamadı.');
  return mapAccountRow(created);
}

export async function updateAccount(
  uid: string,
  accountId: string,
  data: Partial<Omit<TradingAccount, 'id' | 'createdAt'>>
): Promise<void> {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {};

  if (data.name !== undefined) payload.name = clampString(data.name, 80);
  if (data.type !== undefined) payload.type = data.type;
  if (data.initialBalance !== undefined) {
    payload.initial_balance = Math.max(0, toNumber(data.initialBalance, 0));
  }
  if (data.timezone !== undefined) payload.timezone = clampString(data.timezone, 60);
  if (data.broker !== undefined) payload.broker = clampString(data.broker, 80);
  if (data.notes !== undefined) payload.notes = clampString(data.notes, 1000);

  if (Object.keys(payload).length === 0) return;

  const { error } = await client
    .from('chartlog_accounts')
    .update(payload)
    .eq('id', accountId)
    .eq('user_id', uid);

  if (error) throw error;
}

export async function deleteAccount(uid: string, accountId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('chartlog_accounts')
    .delete()
    .eq('id', accountId)
    .eq('user_id', uid);

  if (error) throw error;
}

// ============================================================================
// TRADES
// ============================================================================

export async function getTrades(uid: string): Promise<Trade[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('chartlog_trades')
    .select('*')
    .eq('user_id', uid)
    .order('entry_date', { ascending: false });

  if (error) throw error;

  const rows = (data as TradeRow[]) || [];
  const screenshotPaths = rows
    .map((r) => r.screenshot_path)
    .filter((p): p is string => Boolean(p && !p.startsWith('demo/')));

  const signedUrlMap =
    screenshotPaths.length > 0 ? await createScreenshotSignedUrls(screenshotPaths) : {};

  return rows.map((row) =>
    mapTradeRow(row, row.screenshot_path ? signedUrlMap[row.screenshot_path] : undefined)
  );
}

export const fetchTrades = getTrades;

export async function createTrade(uid: string, data: TradeInput): Promise<Trade> {
  const client = requireSupabase();
  const row = buildTradeInsertRow(uid, data);

  const { data: created, error } = await client
    .from('chartlog_trades')
    .insert(row)
    .select('*')
    .single<TradeRow>();

  if (error || !created) throw error || new Error('İşlem kaydedilemedi.');
  return mapTradeRow(created, data.screenshotUrl ?? undefined);
}

export async function updateTrade(
  uid: string,
  tradeId: string,
  data: Partial<TradeInput>
): Promise<void> {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {};

  if (data.accountId !== undefined) payload.account_id = data.accountId;
  if (data.market !== undefined) payload.market = data.market;
  if (data.symbol !== undefined) payload.symbol = clampString(data.symbol, 30).toUpperCase();
  if (data.direction !== undefined) payload.direction = data.direction;
  if (data.status !== undefined) payload.status = data.status;
  if (data.entryDate !== undefined) payload.entry_date = data.entryDate;
  if (data.exitDate !== undefined) payload.exit_date = data.exitDate;
  if (data.entryPrice !== undefined) payload.entry_price = toNumber(data.entryPrice, 0);
  if (data.exitPrice !== undefined) payload.exit_price = toNullableNumber(data.exitPrice);
  if (data.quantity !== undefined) payload.quantity = toNumber(data.quantity, 0);
  if (data.commission !== undefined) payload.commission = Math.max(0, toNumber(data.commission, 0));
  if (data.stopLoss !== undefined) payload.stop_loss = toNullableNumber(data.stopLoss);
  if (data.takeProfit !== undefined) payload.take_profit = toNullableNumber(data.takeProfit);
  if (data.netPnl !== undefined) payload.net_pnl = toNumber(data.netPnl, 0);
  if (data.pnlPercent !== undefined) payload.pnl_percent = toNumber(data.pnlPercent, 0);
  if (data.riskReward !== undefined) payload.risk_reward = toNullableNumber(data.riskReward);
  if (data.plannedRR !== undefined) payload.planned_rr = toNullableNumber(data.plannedRR);
  if (data.strategy !== undefined) payload.strategy = clampString(data.strategy, 80);
  if (data.emotions !== undefined) payload.emotions = data.emotions.slice(0, 20);
  if (data.mistakes !== undefined) payload.mistakes = data.mistakes.slice(0, 20);
  if (data.preTradeNotes !== undefined) {
    payload.pre_trade_notes = clampString(data.preTradeNotes, 5000);
  }
  if (data.postTradeNotes !== undefined) {
    payload.post_trade_notes = clampString(data.postTradeNotes, 5000);
  }
  if (data.preBias !== undefined) {
    payload.pre_bias = data.preBias ?? null;
  }
  if (data.postBias !== undefined) {
    payload.post_bias = data.postBias ?? null;
  }
  if (data.preBiasNote !== undefined) {
    payload.pre_bias_note = clampString(data.preBiasNote, 500);
  }
  if (data.postBiasNote !== undefined) {
    payload.post_bias_note = clampString(data.postBiasNote, 500);
  }
  if (data.screenshotPath !== undefined) {
    const normalizedPath = data.screenshotPath ? data.screenshotPath.slice(0, 512) : null;
    payload.screenshot_path = normalizedPath;
    if (normalizedPath) {
      payload.screenshot_url = null;
    } else if (data.screenshotUrl !== undefined) {
      payload.screenshot_url = data.screenshotUrl ? data.screenshotUrl.slice(0, 2048) : null;
    }
  } else if (data.screenshotUrl !== undefined) {
    payload.screenshot_url = data.screenshotUrl ? data.screenshotUrl.slice(0, 2048) : null;
  }
  if (data.playbookId !== undefined) payload.playbook_id = data.playbookId || null;
  if (data.checkedRuleIds !== undefined) {
    payload.checked_rule_ids = data.checkedRuleIds.slice(0, 50);
  }
  if (data.ruleComplianceScore !== undefined) {
    payload.rule_compliance_score =
      data.ruleComplianceScore === null
        ? null
        : Math.max(0, Math.min(100, Math.round(Number(data.ruleComplianceScore))));
  }

  if (Object.keys(payload).length === 0) return;

  const { error } = await client
    .from('chartlog_trades')
    .update(payload)
    .eq('id', tradeId)
    .eq('user_id', uid);

  if (error) throw error;
}

export async function deleteTrade(uid: string, tradeId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('chartlog_trades')
    .delete()
    .eq('id', tradeId)
    .eq('user_id', uid);

  if (error) throw error;
}

export async function batchImportTrades(uid: string, trades: TradeInput[]): Promise<Trade[]> {
  const client = requireSupabase();
  const created: Trade[] = [];
  const CHUNK_SIZE = 200;

  for (let i = 0; i < trades.length; i += CHUNK_SIZE) {
    const chunk = trades.slice(i, i + CHUNK_SIZE);
    const rows = chunk.map((item) => buildTradeInsertRow(uid, item));

    const { data, error } = await client
      .from('chartlog_trades')
      .insert(rows)
      .select('*');

    if (error) throw error;
    if (data) {
      created.push(
        ...(data as TradeRow[]).map((row, idx) =>
          mapTradeRow(row, chunk[idx]?.screenshotUrl ?? undefined)
        )
      );
    }
  }

  return created;
}

// ============================================================================
// TAGS (STRATEGIES, EMOTIONS, MISTAKES)
// ============================================================================

export async function getTags(uid: string): Promise<CustomTag[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('chartlog_tags')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data as TagRow[]).map(mapTagRow);
}

export const fetchTags = getTags;

export async function createTag(
  uid: string,
  data: Omit<CustomTag, 'id' | 'createdAt'>
): Promise<CustomTag> {
  const client = requireSupabase();
  const { data: created, error } = await client
    .from('chartlog_tags')
    .insert({
      user_id: uid,
      category: data.category,
      name: clampString(data.name, 50),
      color: clampString(data.color, 30),
      description: clampString(data.description, 300),
    })
    .select('*')
    .single<TagRow>();

  if (error || !created) throw error || new Error('Etiket oluşturulamadı.');
  return mapTagRow(created);
}

export async function updateTag(
  uid: string,
  tagId: string,
  data: Partial<Omit<CustomTag, 'id' | 'createdAt'>>
): Promise<void> {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {};

  if (data.category !== undefined) payload.category = data.category;
  if (data.name !== undefined) payload.name = clampString(data.name, 50);
  if (data.color !== undefined) payload.color = clampString(data.color, 30);
  if (data.description !== undefined) payload.description = clampString(data.description, 300);

  if (Object.keys(payload).length === 0) return;

  const { error } = await client
    .from('chartlog_tags')
    .update(payload)
    .eq('id', tagId)
    .eq('user_id', uid);

  if (error) throw error;
}

export async function deleteTag(uid: string, tagId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('chartlog_tags')
    .delete()
    .eq('id', tagId)
    .eq('user_id', uid);

  if (error) throw error;
}

// ============================================================================
// PLAYBOOKS
// ============================================================================

export async function getPlaybooks(uid: string): Promise<Playbook[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('chartlog_playbooks')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as PlaybookRow[]).map(mapPlaybookRow);
}

export const fetchPlaybooks = getPlaybooks;

export async function createPlaybook(
  uid: string,
  data: Omit<Playbook, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Playbook> {
  const client = requireSupabase();
  const { data: created, error } = await client
    .from('chartlog_playbooks')
    .insert({
      user_id: uid,
      name: clampString(data.name, 80),
      description: clampString(data.description, 1000),
      market: data.market,
      rules: (data.rules ?? []).slice(0, 50),
    })
    .select('*')
    .single<PlaybookRow>();

  if (error || !created) throw error || new Error('Playbook oluşturulamadı.');
  return mapPlaybookRow(created);
}

export async function updatePlaybook(
  uid: string,
  playbookId: string,
  data: Partial<Omit<Playbook, 'id' | 'createdAt'>>
): Promise<void> {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {};

  if (data.name !== undefined) payload.name = clampString(data.name, 80);
  if (data.description !== undefined) payload.description = clampString(data.description, 1000);
  if (data.market !== undefined) payload.market = data.market;
  if (data.rules !== undefined) payload.rules = data.rules.slice(0, 50);

  if (Object.keys(payload).length === 0) return;

  const { error } = await client
    .from('chartlog_playbooks')
    .update(payload)
    .eq('id', playbookId)
    .eq('user_id', uid);

  if (error) throw error;
}

export async function deletePlaybook(uid: string, playbookId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('chartlog_playbooks')
    .delete()
    .eq('id', playbookId)
    .eq('user_id', uid);

  if (error) throw error;
}
