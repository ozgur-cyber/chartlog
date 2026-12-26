'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import * as dbService from '@/lib/supabase/db';
import { deleteTradeScreenshot } from '@/lib/supabase/storage';
import { DEMO_ACCOUNTS, DEMO_PLAYBOOKS, DEMO_TAGS, DEMO_TRADES } from '@/lib/demo-data';
import type { CustomTag, Playbook, Trade, TradeInput, TradingAccount } from '@/types';

const DEMO_DATA_KEY = 'chartlog_demo_data_v1';

interface DemoSnapshot {
  accounts: TradingAccount[];
  trades: Trade[];
  tags: CustomTag[];
  playbooks: Playbook[];
}

interface DataContextValue {
  accounts: TradingAccount[];
  trades: Trade[];
  tags: CustomTag[];
  playbooks: Playbook[];
  selectedAccountId: string; // 'all' or accountId
  setSelectedAccountId: (id: string) => void;
  filteredTradesByAccount: Trade[];
  loading: boolean;
  refreshAll: () => Promise<void>;
  // Account actions
  addAccount: (data: Omit<TradingAccount, 'id' | 'createdAt' | 'updatedAt'>) => Promise<TradingAccount>;
  editAccount: (id: string, data: Partial<Omit<TradingAccount, 'id' | 'createdAt'>>) => Promise<void>;
  removeAccount: (id: string) => Promise<void>;
  // Trade actions
  addTrade: (data: TradeInput) => Promise<Trade>;
  editTrade: (id: string, data: Partial<TradeInput>) => Promise<void>;
  removeTrade: (trade: Trade) => Promise<void>;
  importTradesBatch: (trades: TradeInput[]) => Promise<Trade[]>;
  // Tag actions
  addTag: (data: Omit<CustomTag, 'id' | 'createdAt'>) => Promise<CustomTag>;
  editTag: (id: string, data: Partial<Omit<CustomTag, 'id' | 'createdAt'>>) => Promise<void>;
  removeTag: (id: string) => Promise<void>;
  // Playbook actions
  addPlaybook: (data: Omit<Playbook, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Playbook>;
  editPlaybook: (id: string, data: Partial<Omit<Playbook, 'id' | 'createdAt'>>) => Promise<void>;
  removePlaybook: (id: string) => Promise<void>;
  // Demo reset
  resetDemoData: () => void;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

function readDemoData(): DemoSnapshot {
  try {
    const raw = window.localStorage.getItem(DEMO_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoSnapshot;
      if (parsed.accounts && parsed.trades && parsed.tags && parsed.playbooks) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  const initial: DemoSnapshot = {
    accounts: DEMO_ACCOUNTS,
    trades: DEMO_TRADES,
    tags: DEMO_TAGS,
    playbooks: DEMO_PLAYBOOKS,
  };
  try {
    window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(initial));
  } catch {
    // ignore quota errors
  }
  return initial;
}

function writeDemoData(snapshot: DemoSnapshot) {
  try {
    window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { profile, isDemoMode, loading: authLoading } = useAuth();
  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [tags, setTags] = useState<CustomTag[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  const persistDemo = useCallback(
    (next: Partial<DemoSnapshot>) => {
      if (!isDemoMode) return;
      const snapshot: DemoSnapshot = {
        accounts: next.accounts ?? accounts,
        trades: next.trades ?? trades,
        tags: next.tags ?? tags,
        playbooks: next.playbooks ?? playbooks,
      };
      writeDemoData(snapshot);
    },
    [isDemoMode, accounts, trades, tags, playbooks]
  );

  const refreshAll = useCallback(async () => {
    if (!profile) {
      setAccounts([]);
      setTrades([]);
      setTags([]);
      setPlaybooks([]);
      setSelectedAccountId('all');
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      if (isDemoMode) {
        const snap = readDemoData();
        setAccounts(snap.accounts);
        setTrades(snap.trades);
        setTags(snap.tags);
        setPlaybooks(snap.playbooks);
      } else {
        const [accList, trList, tagList, pbList] = await Promise.all([
          dbService.fetchAccounts(profile.uid),
          dbService.fetchTrades(profile.uid),
          dbService.fetchTags(profile.uid),
          dbService.fetchPlaybooks(profile.uid),
        ]);
        setAccounts(accList);
        setTrades(trList);
        setTags(tagList);
        setPlaybooks(pbList);
      }
    } catch (error) {
      console.error('Veriler yüklenirken hata oluştu:', error);
    } finally {
      setLoading(false);
    }
  }, [profile, isDemoMode]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void refreshAll();
      }
    });
    return () => {
      active = false;
    };
  }, [authLoading, refreshAll]);

  const effectiveSelectedAccountId = useMemo(
    () =>
      selectedAccountId === 'all' || accounts.some((a) => a.id === selectedAccountId)
        ? selectedAccountId
        : 'all',
    [accounts, selectedAccountId]
  );

  const filteredTradesByAccount = useMemo(() => {
    if (effectiveSelectedAccountId === 'all') return trades;
    return trades.filter((t) => t.accountId === effectiveSelectedAccountId);
  }, [trades, effectiveSelectedAccountId]);

  // Accounts CRUD
  const addAccount = useCallback(
    async (data: Omit<TradingAccount, 'id' | 'createdAt' | 'updatedAt'>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const now = new Date().toISOString();
        const created: TradingAccount = {
          id: `acc-${Date.now()}`,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        const next = [...accounts, created];
        setAccounts(next);
        persistDemo({ accounts: next });
        return created;
      }
      const created = await dbService.createAccount(profile.uid, data);
      setAccounts((prev) => [...prev, created]);
      return created;
    },
    [profile, isDemoMode, accounts, persistDemo]
  );

  const editAccount = useCallback(
    async (id: string, data: Partial<Omit<TradingAccount, 'id' | 'createdAt'>>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      const now = new Date().toISOString();
      if (isDemoMode) {
        const next = accounts.map((a) => (a.id === id ? { ...a, ...data, updatedAt: now } : a));
        setAccounts(next);
        persistDemo({ accounts: next });
        return;
      }
      await dbService.updateAccount(profile.uid, id, data);
      setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, ...data, updatedAt: now } : a)));
    },
    [profile, isDemoMode, accounts, persistDemo]
  );

  const removeAccount = useCallback(
    async (id: string) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const nextAcc = accounts.filter((a) => a.id !== id);
        const nextTrades = trades.filter((t) => t.accountId !== id);
        setAccounts(nextAcc);
        setTrades(nextTrades);
        persistDemo({ accounts: nextAcc, trades: nextTrades });
        if (selectedAccountId === id) setSelectedAccountId('all');
        return;
      }
      await dbService.deleteAccount(profile.uid, id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      setTrades((prev) => prev.filter((t) => t.accountId !== id));
      if (selectedAccountId === id) setSelectedAccountId('all');
    },
    [profile, isDemoMode, accounts, trades, selectedAccountId, persistDemo]
  );

  // Trades CRUD
  const addTrade = useCallback(
    async (data: TradeInput) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const now = new Date().toISOString();
        const created: Trade = {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...data,
          symbol: data.symbol.trim().toUpperCase(),
          createdAt: now,
          updatedAt: now,
        };
        const next = [created, ...trades];
        setTrades(next);
        persistDemo({ trades: next });
        return created;
      }
      const created = await dbService.createTrade(profile.uid, data);
      setTrades((prev) => [created, ...prev]);
      return created;
    },
    [profile, isDemoMode, trades, persistDemo]
  );

  const editTrade = useCallback(
    async (id: string, data: Partial<TradeInput>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      const now = new Date().toISOString();
      const normalized = {
        ...data,
        ...(typeof data.symbol === 'string' ? { symbol: data.symbol.trim().toUpperCase() } : {}),
        updatedAt: now,
      };
      if (isDemoMode) {
        const next = trades.map((t) => (t.id === id ? { ...t, ...normalized } : t));
        setTrades(next);
        persistDemo({ trades: next });
        return;
      }
      await dbService.updateTrade(profile.uid, id, data);
      setTrades((prev) => prev.map((t) => (t.id === id ? { ...t, ...normalized } : t)));
    },
    [profile, isDemoMode, trades, persistDemo]
  );

  const removeTrade = useCallback(
    async (trade: Trade) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (trade.screenshotPath) {
        await deleteTradeScreenshot(trade.screenshotPath, isDemoMode);
      }
      if (isDemoMode) {
        const next = trades.filter((t) => t.id !== trade.id);
        setTrades(next);
        persistDemo({ trades: next });
        return;
      }
      await dbService.deleteTrade(profile.uid, trade.id);
      setTrades((prev) => prev.filter((t) => t.id !== trade.id));
    },
    [profile, isDemoMode, trades, persistDemo]
  );

  const importTradesBatch = useCallback(
    async (incoming: TradeInput[]) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const now = new Date().toISOString();
        const created: Trade[] = incoming.map((item, idx) => ({
          id: `tr-imp-${Date.now()}-${idx}`,
          ...item,
          symbol: item.symbol.trim().toUpperCase(),
          createdAt: now,
          updatedAt: now,
        }));
        const next = [...created, ...trades];
        setTrades(next);
        persistDemo({ trades: next });
        return created;
      }
      const created = await dbService.batchImportTrades(profile.uid, incoming);
      setTrades((prev) => [...created, ...prev]);
      return created;
    },
    [profile, isDemoMode, trades, persistDemo]
  );

  // Tags CRUD
  const addTag = useCallback(
    async (data: Omit<CustomTag, 'id' | 'createdAt'>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const created: CustomTag = {
          id: `tag-${Date.now()}`,
          ...data,
          createdAt: new Date().toISOString(),
        };
        const next = [...tags, created];
        setTags(next);
        persistDemo({ tags: next });
        return created;
      }
      const created = await dbService.createTag(profile.uid, data);
      setTags((prev) => [...prev, created]);
      return created;
    },
    [profile, isDemoMode, tags, persistDemo]
  );

  const editTag = useCallback(
    async (id: string, data: Partial<Omit<CustomTag, 'id' | 'createdAt'>>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const next = tags.map((t) => (t.id === id ? { ...t, ...data } : t));
        setTags(next);
        persistDemo({ tags: next });
        return;
      }
      await dbService.updateTag(profile.uid, id, data);
      setTags((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));
    },
    [profile, isDemoMode, tags, persistDemo]
  );

  const removeTag = useCallback(
    async (id: string) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const next = tags.filter((t) => t.id !== id);
        setTags(next);
        persistDemo({ tags: next });
        return;
      }
      await dbService.deleteTag(profile.uid, id);
      setTags((prev) => prev.filter((t) => t.id !== id));
    },
    [profile, isDemoMode, tags, persistDemo]
  );

  // Playbooks CRUD
  const addPlaybook = useCallback(
    async (data: Omit<Playbook, 'id' | 'createdAt' | 'updatedAt'>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const now = new Date().toISOString();
        const created: Playbook = {
          id: `pb-${Date.now()}`,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        const next = [created, ...playbooks];
        setPlaybooks(next);
        persistDemo({ playbooks: next });
        return created;
      }
      const created = await dbService.createPlaybook(profile.uid, data);
      setPlaybooks((prev) => [created, ...prev]);
      return created;
    },
    [profile, isDemoMode, playbooks, persistDemo]
  );

  const editPlaybook = useCallback(
    async (id: string, data: Partial<Omit<Playbook, 'id' | 'createdAt'>>) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      const now = new Date().toISOString();
      if (isDemoMode) {
        const next = playbooks.map((p) => (p.id === id ? { ...p, ...data, updatedAt: now } : p));
        setPlaybooks(next);
        persistDemo({ playbooks: next });
        return;
      }
      await dbService.updatePlaybook(profile.uid, id, data);
      setPlaybooks((prev) => prev.map((p) => (p.id === id ? { ...p, ...data, updatedAt: now } : p)));
    },
    [profile, isDemoMode, playbooks, persistDemo]
  );

  const removePlaybook = useCallback(
    async (id: string) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const next = playbooks.filter((p) => p.id !== id);
        setPlaybooks(next);
        persistDemo({ playbooks: next });
        return;
      }
      await dbService.deletePlaybook(profile.uid, id);
      setPlaybooks((prev) => prev.filter((p) => p.id !== id));
    },
    [profile, isDemoMode, playbooks, persistDemo]
  );

  const resetDemoData = useCallback(() => {
    const initial: DemoSnapshot = {
      accounts: DEMO_ACCOUNTS,
      trades: DEMO_TRADES,
      tags: DEMO_TAGS,
      playbooks: DEMO_PLAYBOOKS,
    };
    writeDemoData(initial);
    setAccounts(initial.accounts);
    setTrades(initial.trades);
    setTags(initial.tags);
    setPlaybooks(initial.playbooks);
    setSelectedAccountId('all');
  }, []);

  return (
    <DataContext.Provider
      value={{
        accounts,
        trades,
        tags,
        playbooks,
        selectedAccountId: effectiveSelectedAccountId,
        setSelectedAccountId,
        filteredTradesByAccount,
        loading,
        refreshAll,
        addAccount,
        editAccount,
        removeAccount,
        addTrade,
        editTrade,
        removeTrade,
        importTradesBatch,
        addTag,
        editTag,
        removeTag,
        addPlaybook,
        editPlaybook,
        removePlaybook,
        resetDemoData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
