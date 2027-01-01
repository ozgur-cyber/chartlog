'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  getUserProfile,
  ensureUserProfile,
  loginWithEmail,
  logoutCurrentUser,
  registerWithEmail,
  changeUsername,
  changeUserPassword,
  deleteAccountCompletely,
  resendVerification,
} from '@/lib/supabase/auth';
import { DEMO_USER } from '@/lib/demo-data';
import { uploadProfileAvatar, deleteProfileAvatar } from '@/lib/avatar';
import type { UserProfile } from '@/types';

const DEMO_SESSION_KEY = 'chartlog_demo_session';
const DEMO_PROFILE_KEY = 'chartlog_demo_profile';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  backendReady: boolean;
  emailVerified: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (params: {
    username: string;
    email: string;
    password: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  enterDemoMode: () => void;
  logout: () => Promise<void>;
  updateUsername: (newUsername: string) => Promise<void>;
  updateAvatar: (file: File) => Promise<string>;
  removeAvatar: () => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: (currentPassword: string) => Promise<void>;
  sendVerification: (email?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authChecked, setAuthChecked] = useState(() => !isSupabaseConfigured || !supabase);
  const [loading, setLoading] = useState(true);

  const loadDemoProfile = useCallback((): UserProfile => {
    try {
      const raw = window.localStorage.getItem(DEMO_PROFILE_KEY);
      if (raw) return JSON.parse(raw) as UserProfile;
    } catch {
      // Fallback
    }
    return DEMO_USER;
  }, []);

  // 1. Subscribe to Supabase auth state without running DB calls inside onAuthStateChange
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.session?.user ?? null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthChecked(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setAuthChecked(true);
      if (
        event === 'PASSWORD_RECOVERY' &&
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/sifre-sifirla')
      ) {
        window.location.replace('/sifre-sifirla/?recovery=1');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // 2. Hydrate profile whenever authenticated user changes
  useEffect(() => {
    if (!authChecked) return;

    let cancelled = false;

    async function hydrateProfile() {
      if (user) {
        setIsDemoMode(false);
        try {
          window.localStorage.removeItem(DEMO_SESSION_KEY);
        } catch {
          // Ignore storage error
        }

        const isVerified = Boolean(user.email_confirmed_at);
        const metaUsername =
          typeof user.user_metadata?.username === 'string'
            ? user.user_metadata.username
            : undefined;
        const metaAvatarUrl =
          typeof user.user_metadata?.avatar_url === 'string' && user.user_metadata.avatar_url.trim()
            ? user.user_metadata.avatar_url.trim()
            : null;

        try {
          let docProfile = await getUserProfile(user.id, isVerified);
          if (!docProfile) {
            docProfile = await ensureUserProfile(metaUsername, isVerified);
          }

          if (cancelled) return;

          if (docProfile) {
            setProfile({
              ...docProfile,
              avatarUrl: metaAvatarUrl ?? docProfile.avatarUrl ?? null,
              emailVerified: isVerified,
            });
          } else {
            const fallbackName = metaUsername || user.email?.split('@')[0] || 'trader';
            setProfile({
              uid: user.id,
              username: fallbackName,
              usernameLower: fallbackName.toLowerCase(),
              email: user.email || '',
              avatarUrl: metaAvatarUrl,
              emailVerified: isVerified,
              defaultAccountId: null,
              createdAt: user.created_at || new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          }
        } catch {
          if (!cancelled) setProfile(null);
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      // No live authenticated user: check Demo Mode
      let demoActive = false;
      try {
        demoActive = window.localStorage.getItem(DEMO_SESSION_KEY) === 'true';
      } catch {
        demoActive = false;
      }

      if (demoActive) {
        setIsDemoMode(true);
        setProfile(loadDemoProfile());
      } else {
        setIsDemoMode(false);
        setProfile(null);
      }
      setLoading(false);
    }

    hydrateProfile();

    return () => {
      cancelled = true;
    };
  }, [user, authChecked, loadDemoProfile]);

  const enterDemoMode = useCallback(() => {
    window.localStorage.setItem(DEMO_SESSION_KEY, 'true');
    const demoProf = loadDemoProfile();
    setIsDemoMode(true);
    setProfile(demoProf);
  }, [loadDemoProfile]);

  const login = useCallback(async (email: string, password: string) => {
    const authedUser = await loginWithEmail(email, password);
    setUser(authedUser);
  }, []);

  const register = useCallback(
    async (params: { username: string; email: string; password: string }) => {
      const res = await registerWithEmail(params);
      if (!res.needsEmailConfirmation) {
        setUser(res.user);
        setProfile(res.profile);
      }
      return { needsEmailConfirmation: res.needsEmailConfirmation };
    },
    []
  );

  const logout = useCallback(async () => {
    if (isDemoMode) {
      window.localStorage.removeItem(DEMO_SESSION_KEY);
      setIsDemoMode(false);
      setProfile(null);
      return;
    }
    await logoutCurrentUser();
    setUser(null);
    setProfile(null);
  }, [isDemoMode]);

  const emailVerified = isDemoMode
    ? true
    : Boolean(user?.email_confirmed_at ?? profile?.emailVerified ?? false);

  const updateUsername = useCallback(
    async (newUsername: string) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        const updated: UserProfile = {
          ...profile,
          username: newUsername.trim(),
          usernameLower: newUsername.trim().toLowerCase(),
          updatedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(updated));
        setProfile(updated);
        return;
      }
      const updated = await changeUsername(profile.uid, profile.usernameLower, newUsername);
      setProfile({
        ...updated,
        avatarUrl: profile.avatarUrl ?? null,
        emailVerified: Boolean(user?.email_confirmed_at),
      });
    },
    [isDemoMode, profile, user]
  );

  const updateAvatar = useCallback(
    async (file: File): Promise<string> => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      const url = await uploadProfileAvatar(file, isDemoMode);
      const updated: UserProfile = {
        ...profile,
        avatarUrl: url,
        updatedAt: new Date().toISOString(),
      };
      if (isDemoMode) {
        try {
          window.localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota error
        }
      }
      setProfile(updated);
      return url;
    },
    [isDemoMode, profile]
  );

  const removeAvatar = useCallback(async () => {
    if (!profile) throw new Error('Oturum bulunamadı.');
    await deleteProfileAvatar(isDemoMode);
    const updated: UserProfile = {
      ...profile,
      avatarUrl: null,
      updatedAt: new Date().toISOString(),
    };
    if (isDemoMode) {
      try {
        window.localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore
      }
    }
    setProfile(updated);
  }, [isDemoMode, profile]);

  const updatePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (isDemoMode) {
        return;
      }
      const email = user?.email || profile?.email;
      if (!email) throw new Error('Aktif kullanıcı oturumu bulunamadı.');
      await changeUserPassword(email, currentPassword, newPassword);
    },
    [isDemoMode, user, profile]
  );

  const deleteAccount = useCallback(
    async (currentPassword: string) => {
      if (!profile) throw new Error('Oturum bulunamadı.');
      if (isDemoMode) {
        window.localStorage.removeItem(DEMO_SESSION_KEY);
        window.localStorage.removeItem(DEMO_PROFILE_KEY);
        window.localStorage.removeItem('chartlog_demo_data_v1');
        setIsDemoMode(false);
        setProfile(null);
        return;
      }
      const email = user?.email || profile.email;
      if (!email) throw new Error('Aktif kullanıcı oturumu bulunamadı.');
      await deleteAccountCompletely(profile.uid, email, currentPassword);
      setUser(null);
      setProfile(null);
    },
    [isDemoMode, profile, user]
  );

  const sendVerification = useCallback(
    async (email?: string) => {
      if (isDemoMode) return;
      await resendVerification(email || user?.email || profile?.email);
    },
    [isDemoMode, user, profile]
  );

  const refreshProfile = useCallback(async () => {
    if (isDemoMode || !supabase) return;
    const { data } = await supabase.auth.getUser();
    const freshUser = data.user;
    if (!freshUser) return;
    setUser(freshUser);
    const verified = Boolean(freshUser.email_confirmed_at);
    const metaAvatarUrl =
      typeof freshUser.user_metadata?.avatar_url === 'string' &&
      freshUser.user_metadata.avatar_url.trim()
        ? freshUser.user_metadata.avatar_url.trim()
        : null;
    const docProfile = await getUserProfile(freshUser.id, verified);
    if (docProfile) {
      setProfile({ ...docProfile, avatarUrl: metaAvatarUrl, emailVerified: verified });
    }
  }, [isDemoMode]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isDemoMode,
        backendReady: isSupabaseConfigured,
        emailVerified,
        login,
        register,
        enterDemoMode,
        logout,
        updateUsername,
        updateAvatar,
        removeAvatar,
        updatePassword,
        deleteAccount,
        sendVerification,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
