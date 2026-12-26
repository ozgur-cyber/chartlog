-- ============================================================================
-- ChartLog Initial Schema Migration (Isolated Namespace: chartlog_*)
-- Target: Supabase PostgreSQL 17
-- Isolation Guarantee:
--   - All ChartLog tables, indexes, functions, triggers, policies, and bucket
--     are prefixed with `chartlog_` / `chartlog-`.
--   - Existing unrelated objects (e.g., `public.kare_downloads`) are NEVER
--     touched, altered, dropped, or referenced.
-- ============================================================================

-- Ensure pgcrypto is available for gen_random_uuid() (built-in on PG 13+, safe fallback)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES (Created in dependency order)
-- ============================================================================

-- 1.1 User Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.chartlog_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  username_lower text NOT NULL,
  email text NOT NULL,
  default_account_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chartlog_profiles_username_len_chk CHECK (char_length(username) BETWEEN 3 AND 30),
  CONSTRAINT chartlog_profiles_username_lower_format_chk CHECK (username_lower ~ '^[a-z0-9._-]{3,30}$'),
  CONSTRAINT chartlog_profiles_username_lower_match_chk CHECK (lower(username) = username_lower),
  CONSTRAINT chartlog_profiles_username_lower_key UNIQUE (username_lower),
  CONSTRAINT chartlog_profiles_email_len_chk CHECK (char_length(email) BETWEEN 3 AND 254)
);

-- 1.2 Trading Accounts / Portfolios
CREATE TABLE IF NOT EXISTS public.chartlog_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL,
  initial_balance numeric NOT NULL DEFAULT 0,
  timezone text NOT NULL DEFAULT 'Europe/Istanbul',
  broker text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chartlog_accounts_name_len_chk CHECK (char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT chartlog_accounts_type_chk CHECK (type IN ('crypto', 'forex', 'stocks', 'prop_firm', 'futures', 'demo', 'other')),
  CONSTRAINT chartlog_accounts_initial_balance_chk CHECK (initial_balance >= 0),
  CONSTRAINT chartlog_accounts_timezone_len_chk CHECK (char_length(timezone) BETWEEN 1 AND 60),
  CONSTRAINT chartlog_accounts_broker_len_chk CHECK (char_length(broker) <= 80),
  CONSTRAINT chartlog_accounts_notes_len_chk CHECK (char_length(notes) <= 1000)
);

-- 1.3 Add default_account_id foreign key on chartlog_profiles (ON DELETE SET NULL)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chartlog_profiles_default_account_id_fkey'
      AND conrelid = 'public.chartlog_profiles'::regclass
  ) THEN
    ALTER TABLE public.chartlog_profiles
      ADD CONSTRAINT chartlog_profiles_default_account_id_fkey
      FOREIGN KEY (default_account_id)
      REFERENCES public.chartlog_accounts(id)
      ON DELETE SET NULL;
  END IF;
END
$$;

-- 1.4 Playbooks
CREATE TABLE IF NOT EXISTS public.chartlog_playbooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  market text NOT NULL,
  rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chartlog_playbooks_name_len_chk CHECK (char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT chartlog_playbooks_desc_len_chk CHECK (char_length(description) <= 1000),
  CONSTRAINT chartlog_playbooks_market_chk CHECK (market IN ('all', 'crypto', 'forex', 'us_stocks', 'commodities', 'indices')),
  CONSTRAINT chartlog_playbooks_rules_array_chk CHECK (jsonb_typeof(rules) = 'array' AND jsonb_array_length(rules) <= 50)
);

-- 1.5 Custom Tags (Strategies, Emotions, Mistakes)
CREATE TABLE IF NOT EXISTS public.chartlog_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL,
  name text NOT NULL,
  color text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chartlog_tags_category_chk CHECK (category IN ('strategy', 'emotion', 'mistake')),
  CONSTRAINT chartlog_tags_name_len_chk CHECK (char_length(name) BETWEEN 1 AND 50),
  CONSTRAINT chartlog_tags_color_len_chk CHECK (char_length(color) BETWEEN 1 AND 30),
  CONSTRAINT chartlog_tags_desc_len_chk CHECK (char_length(description) <= 300)
);

-- 1.6 Trades
CREATE TABLE IF NOT EXISTS public.chartlog_trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.chartlog_accounts(id) ON DELETE CASCADE,
  market text NOT NULL,
  symbol text NOT NULL,
  direction text NOT NULL,
  status text NOT NULL,
  entry_date timestamptz NOT NULL,
  exit_date timestamptz NULL,
  entry_price numeric NOT NULL,
  exit_price numeric NULL,
  quantity numeric NOT NULL,
  commission numeric NOT NULL DEFAULT 0,
  stop_loss numeric NULL,
  take_profit numeric NULL,
  net_pnl numeric NOT NULL DEFAULT 0,
  pnl_percent numeric NOT NULL DEFAULT 0,
  risk_reward numeric NULL,
  planned_rr numeric NULL,
  strategy text NOT NULL DEFAULT '',
  emotions text[] NOT NULL DEFAULT '{}',
  mistakes text[] NOT NULL DEFAULT '{}',
  pre_trade_notes text NOT NULL DEFAULT '',
  post_trade_notes text NOT NULL DEFAULT '',
  screenshot_url text NULL,
  screenshot_path text NULL,
  playbook_id uuid NULL REFERENCES public.chartlog_playbooks(id) ON DELETE SET NULL,
  checked_rule_ids text[] NOT NULL DEFAULT '{}',
  rule_compliance_score integer NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chartlog_trades_market_chk CHECK (market IN ('crypto', 'forex', 'us_stocks', 'commodities', 'indices')),
  CONSTRAINT chartlog_trades_symbol_len_chk CHECK (char_length(symbol) BETWEEN 1 AND 30),
  CONSTRAINT chartlog_trades_direction_chk CHECK (direction IN ('long', 'short')),
  CONSTRAINT chartlog_trades_status_chk CHECK (status IN ('open', 'closed')),
  CONSTRAINT chartlog_trades_entry_price_chk CHECK (entry_price > 0),
  CONSTRAINT chartlog_trades_exit_price_chk CHECK (exit_price IS NULL OR exit_price >= 0),
  CONSTRAINT chartlog_trades_quantity_chk CHECK (quantity > 0),
  CONSTRAINT chartlog_trades_commission_chk CHECK (commission >= 0),
  CONSTRAINT chartlog_trades_stop_loss_chk CHECK (stop_loss IS NULL OR stop_loss >= 0),
  CONSTRAINT chartlog_trades_take_profit_chk CHECK (take_profit IS NULL OR take_profit >= 0),
  CONSTRAINT chartlog_trades_strategy_len_chk CHECK (char_length(strategy) <= 80),
  CONSTRAINT chartlog_trades_emotions_len_chk CHECK (cardinality(emotions) <= 20),
  CONSTRAINT chartlog_trades_mistakes_len_chk CHECK (cardinality(mistakes) <= 20),
  CONSTRAINT chartlog_trades_pre_notes_len_chk CHECK (char_length(pre_trade_notes) <= 5000),
  CONSTRAINT chartlog_trades_post_notes_len_chk CHECK (char_length(post_trade_notes) <= 5000),
  CONSTRAINT chartlog_trades_screenshot_url_len_chk CHECK (screenshot_url IS NULL OR char_length(screenshot_url) <= 2048),
  CONSTRAINT chartlog_trades_screenshot_path_chk CHECK (
    screenshot_path IS NULL
    OR (char_length(screenshot_path) BETWEEN 1 AND 512 AND position('..' in screenshot_path) = 0)
  ),
  CONSTRAINT chartlog_trades_checked_rules_len_chk CHECK (cardinality(checked_rule_ids) <= 50),
  CONSTRAINT chartlog_trades_compliance_chk CHECK (
    rule_compliance_score IS NULL OR (rule_compliance_score BETWEEN 0 AND 100)
  )
);

-- ============================================================================
-- 2. INDEXES (Query patterns + Foreign Key indexes for advisor cleanliness)
-- ============================================================================

CREATE INDEX IF NOT EXISTS chartlog_profiles_default_account_id_idx
  ON public.chartlog_profiles (default_account_id);

CREATE INDEX IF NOT EXISTS chartlog_accounts_user_created_idx
  ON public.chartlog_accounts (user_id, created_at ASC);

CREATE INDEX IF NOT EXISTS chartlog_playbooks_user_created_idx
  ON public.chartlog_playbooks (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS chartlog_tags_user_created_idx
  ON public.chartlog_tags (user_id, created_at ASC);

CREATE INDEX IF NOT EXISTS chartlog_trades_user_entry_idx
  ON public.chartlog_trades (user_id, entry_date DESC);

CREATE INDEX IF NOT EXISTS chartlog_trades_user_account_entry_idx
  ON public.chartlog_trades (user_id, account_id, entry_date DESC);

CREATE INDEX IF NOT EXISTS chartlog_trades_user_market_entry_idx
  ON public.chartlog_trades (user_id, market, entry_date DESC);

CREATE INDEX IF NOT EXISTS chartlog_trades_account_id_idx
  ON public.chartlog_trades (account_id);

CREATE INDEX IF NOT EXISTS chartlog_trades_playbook_id_idx
  ON public.chartlog_trades (playbook_id);

-- ============================================================================
-- 3. UPDATED_AT TRIGGER FUNCTION & TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.chartlog_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS chartlog_profiles_set_updated_at ON public.chartlog_profiles;
CREATE TRIGGER chartlog_profiles_set_updated_at
  BEFORE UPDATE ON public.chartlog_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.chartlog_set_updated_at();

DROP TRIGGER IF EXISTS chartlog_accounts_set_updated_at ON public.chartlog_accounts;
CREATE TRIGGER chartlog_accounts_set_updated_at
  BEFORE UPDATE ON public.chartlog_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.chartlog_set_updated_at();

DROP TRIGGER IF EXISTS chartlog_playbooks_set_updated_at ON public.chartlog_playbooks;
CREATE TRIGGER chartlog_playbooks_set_updated_at
  BEFORE UPDATE ON public.chartlog_playbooks
  FOR EACH ROW
  EXECUTE FUNCTION public.chartlog_set_updated_at();

DROP TRIGGER IF EXISTS chartlog_trades_set_updated_at ON public.chartlog_trades;
CREATE TRIGGER chartlog_trades_set_updated_at
  BEFORE UPDATE ON public.chartlog_trades
  FOR EACH ROW
  EXECUTE FUNCTION public.chartlog_set_updated_at();

-- ============================================================================
-- 4. ROW-LEVEL SECURITY (RLS) & LEAST-PRIVILEGE GRANTS
-- ============================================================================

-- 4.1 chartlog_profiles
ALTER TABLE public.chartlog_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chartlog_profiles FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chartlog_profiles TO authenticated;

DROP POLICY IF EXISTS chartlog_profiles_select_own ON public.chartlog_profiles;
CREATE POLICY chartlog_profiles_select_own
  ON public.chartlog_profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS chartlog_profiles_insert_own ON public.chartlog_profiles;
CREATE POLICY chartlog_profiles_insert_own
  ON public.chartlog_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = id
    AND (
      default_account_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.chartlog_accounts a
        WHERE a.id = default_account_id AND a.user_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS chartlog_profiles_update_own ON public.chartlog_profiles;
CREATE POLICY chartlog_profiles_update_own
  ON public.chartlog_profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK (
    (select auth.uid()) = id
    AND (
      default_account_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.chartlog_accounts a
        WHERE a.id = default_account_id AND a.user_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS chartlog_profiles_delete_own ON public.chartlog_profiles;
CREATE POLICY chartlog_profiles_delete_own
  ON public.chartlog_profiles
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = id);

-- 4.2 chartlog_accounts
ALTER TABLE public.chartlog_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chartlog_accounts FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chartlog_accounts TO authenticated;

DROP POLICY IF EXISTS chartlog_accounts_select_own ON public.chartlog_accounts;
CREATE POLICY chartlog_accounts_select_own
  ON public.chartlog_accounts
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_accounts_insert_own ON public.chartlog_accounts;
CREATE POLICY chartlog_accounts_insert_own
  ON public.chartlog_accounts
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_accounts_update_own ON public.chartlog_accounts;
CREATE POLICY chartlog_accounts_update_own
  ON public.chartlog_accounts
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_accounts_delete_own ON public.chartlog_accounts;
CREATE POLICY chartlog_accounts_delete_own
  ON public.chartlog_accounts
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4.3 chartlog_playbooks
ALTER TABLE public.chartlog_playbooks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chartlog_playbooks FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chartlog_playbooks TO authenticated;

DROP POLICY IF EXISTS chartlog_playbooks_select_own ON public.chartlog_playbooks;
CREATE POLICY chartlog_playbooks_select_own
  ON public.chartlog_playbooks
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_playbooks_insert_own ON public.chartlog_playbooks;
CREATE POLICY chartlog_playbooks_insert_own
  ON public.chartlog_playbooks
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_playbooks_update_own ON public.chartlog_playbooks;
CREATE POLICY chartlog_playbooks_update_own
  ON public.chartlog_playbooks
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_playbooks_delete_own ON public.chartlog_playbooks;
CREATE POLICY chartlog_playbooks_delete_own
  ON public.chartlog_playbooks
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4.4 chartlog_tags
ALTER TABLE public.chartlog_tags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chartlog_tags FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chartlog_tags TO authenticated;

DROP POLICY IF EXISTS chartlog_tags_select_own ON public.chartlog_tags;
CREATE POLICY chartlog_tags_select_own
  ON public.chartlog_tags
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_tags_insert_own ON public.chartlog_tags;
CREATE POLICY chartlog_tags_insert_own
  ON public.chartlog_tags
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_tags_update_own ON public.chartlog_tags;
CREATE POLICY chartlog_tags_update_own
  ON public.chartlog_tags
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_tags_delete_own ON public.chartlog_tags;
CREATE POLICY chartlog_tags_delete_own
  ON public.chartlog_tags
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4.5 chartlog_trades (including cross-tenant account_id & playbook_id FK ownership checks)
ALTER TABLE public.chartlog_trades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chartlog_trades FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chartlog_trades TO authenticated;

DROP POLICY IF EXISTS chartlog_trades_select_own ON public.chartlog_trades;
CREATE POLICY chartlog_trades_select_own
  ON public.chartlog_trades
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chartlog_trades_insert_own ON public.chartlog_trades;
CREATE POLICY chartlog_trades_insert_own
  ON public.chartlog_trades
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.chartlog_accounts a
      WHERE a.id = account_id AND a.user_id = (select auth.uid())
    )
    AND (
      playbook_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.chartlog_playbooks p
        WHERE p.id = playbook_id AND p.user_id = (select auth.uid())
      )
    )
    AND (
      screenshot_path IS NULL
      OR screenshot_path LIKE ('users/' || (select auth.uid())::text || '/trades/%')
    )
  );

DROP POLICY IF EXISTS chartlog_trades_update_own ON public.chartlog_trades;
CREATE POLICY chartlog_trades_update_own
  ON public.chartlog_trades
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.chartlog_accounts a
      WHERE a.id = account_id AND a.user_id = (select auth.uid())
    )
    AND (
      playbook_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.chartlog_playbooks p
        WHERE p.id = playbook_id AND p.user_id = (select auth.uid())
      )
    )
    AND (
      screenshot_path IS NULL
      OR screenshot_path LIKE ('users/' || (select auth.uid())::text || '/trades/%')
    )
  );

DROP POLICY IF EXISTS chartlog_trades_delete_own ON public.chartlog_trades;
CREATE POLICY chartlog_trades_delete_own
  ON public.chartlog_trades
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================================================
-- 5. SECURE POSTGRES FUNCTIONS & AUTH TRIGGER (Immutable search_path)
-- ============================================================================

-- 5.1 Unauthenticated-safe username availability check (no PII leaked)
CREATE OR REPLACE FUNCTION public.chartlog_is_username_available(p_username text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trimmed text;
BEGIN
  IF p_username IS NULL THEN
    RETURN false;
  END IF;

  v_trimmed := btrim(p_username);

  IF v_trimmed !~ '^[a-zA-Z0-9._-]{3,30}$' THEN
    RETURN false;
  END IF;

  RETURN NOT EXISTS (
    SELECT 1
    FROM public.chartlog_profiles
    WHERE username_lower = lower(v_trimmed)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.chartlog_is_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chartlog_is_username_available(text) TO anon, authenticated;

-- 5.2 Internal idempotent user seeding helper (NOT executable by anon/authenticated)
CREATE OR REPLACE FUNCTION public.chartlog_seed_user(
  p_uid uuid,
  p_email text,
  p_username text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username text;
  v_username_lower text;
  v_email text;
  v_account_id uuid;
  v_suffix text;
BEGIN
  IF p_uid IS NULL THEN
    RAISE EXCEPTION 'p_uid cannot be null';
  END IF;

  -- Idempotency guard: if profile already exists, skip seeding
  IF EXISTS (SELECT 1 FROM public.chartlog_profiles WHERE id = p_uid) THEN
    RETURN;
  END IF;

  v_email := COALESCE(NULLIF(btrim(p_email), ''), 'user_' || left(replace(p_uid::text, '-', ''), 8) || '@chartlog.local');

  -- Use requested username if valid; otherwise generate a safe deterministic fallback
  IF p_username IS NOT NULL AND btrim(p_username) ~ '^[a-zA-Z0-9._-]{3,30}$' THEN
    v_username := btrim(p_username);
    v_username_lower := lower(v_username);
  ELSE
    v_suffix := left(replace(p_uid::text, '-', ''), 8);
    v_username := 'trader_' || v_suffix;
    v_username_lower := lower(v_username);
    IF EXISTS (SELECT 1 FROM public.chartlog_profiles WHERE username_lower = v_username_lower) THEN
      v_username := 'trader_' || left(replace(gen_random_uuid()::text, '-', ''), 10);
      v_username_lower := lower(v_username);
    END IF;
  END IF;

  INSERT INTO public.chartlog_profiles (id, username, username_lower, email, default_account_id)
  VALUES (p_uid, v_username, v_username_lower, v_email, NULL);

  -- Create default USD trading portfolio
  INSERT INTO public.chartlog_accounts (user_id, name, type, initial_balance, timezone, broker, notes)
  VALUES (
    p_uid,
    'Ana İşlem Hesabı',
    'crypto',
    10000,
    'Europe/Istanbul',
    '',
    'Varsayılan USD işlem portföyü'
  )
  RETURNING id INTO v_account_id;

  UPDATE public.chartlog_profiles
  SET default_account_id = v_account_id
  WHERE id = p_uid;

  -- Seed all 18 DEFAULT_TAGS matching src/types/index.ts verbatim
  INSERT INTO public.chartlog_tags (user_id, category, name, color, description)
  VALUES
    -- Strategies (6)
    (p_uid, 'strategy', 'Breakout', '#10b981', 'Kırılım ve momentum devam stratejisi'),
    (p_uid, 'strategy', 'Scalp', '#0ea5e9', 'Kısa zaman diliminde hızlı giriş-çıkış'),
    (p_uid, 'strategy', 'Swing', '#f59e0b', 'Çok günlük trend ve yapı takibi'),
    (p_uid, 'strategy', 'Destek/Direnç', '#14b8a6', 'Ana yatay seviyelerden tepki işlemi'),
    (p_uid, 'strategy', 'Likidite Süpürme', '#06b6d4', 'Stop avı sonrası yön değişimi'),
    (p_uid, 'strategy', 'Trend Takibi', '#22c55e', 'Yapısal geri çekilmeden trende katılım'),
    -- Emotions (7)
    (p_uid, 'emotion', 'Planlı', '#10b981', 'Kurallara tam uyumlu, sakin yürütme'),
    (p_uid, 'emotion', 'Sabırlı', '#14b8a6', 'Onay bekleyerek doğru bölgeden giriş'),
    (p_uid, 'emotion', 'Özgüvenli', '#0ea5e9', 'Analize ve risk yönetimine güven'),
    (p_uid, 'emotion', 'FOMO', '#f59e0b', 'Fırsatı kaçırma korkusuyla geç giriş'),
    (p_uid, 'emotion', 'İntikam İşlemi', '#f43f5e', 'Kayıp sonrası duygusal telafi arayışı'),
    (p_uid, 'emotion', 'Stresli', '#ef4444', 'Pozisyon büyüklüğü veya belirsizlik kaynaklı gerginlik'),
    (p_uid, 'emotion', 'Tereddütlü', '#eab308', 'Kararsızlık ve erken çıkış eğilimi'),
    -- Mistakes (5)
    (p_uid, 'mistake', 'Stop Taşıma', '#f43f5e', 'Zarar kes seviyesini genişletme'),
    (p_uid, 'mistake', 'Erken Çıkış', '#f59e0b', 'Hedefe ulaşmadan kârda pozisyonu kapatma'),
    (p_uid, 'mistake', 'Aşırı Kaldıraç', '#ef4444', 'Planlanan risk yüzdesinin üzerine çıkma'),
    (p_uid, 'mistake', 'Onaysız Giriş', '#fb923c', 'Playbook kuralları oluşmadan pozisyon açma'),
    (p_uid, 'mistake', 'Haber Öncesi İşlem', '#eab308', 'Yüksek volatiliteli makro veri öncesi gereksiz risk');
END;
$$;

REVOKE ALL ON FUNCTION public.chartlog_seed_user(uuid, text, text) FROM PUBLIC, anon, authenticated;

-- 5.3 Auth trigger for new ChartLog users ONLY (leaves non-ChartLog signups untouched)
CREATE OR REPLACE FUNCTION public.chartlog_handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'app', '') = 'chartlog' THEN
    PERFORM public.chartlog_seed_user(
      NEW.id,
      COALESCE(NEW.email, ''),
      NEW.raw_user_meta_data->>'username'
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.chartlog_handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chartlog_on_auth_user_created ON auth.users;
CREATE TRIGGER chartlog_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.chartlog_handle_new_user();

-- 5.4 Authenticated idempotent setup RPC (ensures profile/account/tags exist)
CREATE OR REPLACE FUNCTION public.chartlog_ensure_user_setup(p_username text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_meta_username text;
  v_profile public.chartlog_profiles%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT u.email, u.raw_user_meta_data->>'username'
    INTO v_email, v_meta_username
  FROM auth.users u
  WHERE u.id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authenticated user not found' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.chartlog_profiles WHERE id = v_uid) THEN
    PERFORM public.chartlog_seed_user(
      v_uid,
      COALESCE(v_email, ''),
      COALESCE(NULLIF(btrim(p_username), ''), v_meta_username)
    );
  END IF;

  SELECT *
    INTO v_profile
  FROM public.chartlog_profiles
  WHERE id = v_uid;

  RETURN to_jsonb(v_profile);
END;
$$;

REVOKE ALL ON FUNCTION public.chartlog_ensure_user_setup(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chartlog_ensure_user_setup(text) TO authenticated;

-- 5.5 Authenticated complete self-account deletion RPC
CREATE OR REPLACE FUNCTION public.chartlog_delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.chartlog_trades WHERE user_id = v_uid;
  DELETE FROM public.chartlog_playbooks WHERE user_id = v_uid;
  DELETE FROM public.chartlog_tags WHERE user_id = v_uid;
  UPDATE public.chartlog_profiles SET default_account_id = NULL WHERE id = v_uid;
  DELETE FROM public.chartlog_accounts WHERE user_id = v_uid;
  DELETE FROM public.chartlog_profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.chartlog_delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chartlog_delete_my_account() TO authenticated;

-- ============================================================================
-- 6. PRIVATE STORAGE BUCKET & OWNER-ONLY RLS POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chartlog-screenshots',
  'chartlog-screenshots',
  false,
  10485760,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS chartlog_screenshots_select_own ON storage.objects;
CREATE POLICY chartlog_screenshots_select_own
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'chartlog-screenshots'
    AND (storage.foldername(name))[1] = 'users'
    AND (storage.foldername(name))[2] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS chartlog_screenshots_insert_own ON storage.objects;
CREATE POLICY chartlog_screenshots_insert_own
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'chartlog-screenshots'
    AND (storage.foldername(name))[1] = 'users'
    AND (storage.foldername(name))[2] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS chartlog_screenshots_update_own ON storage.objects;
CREATE POLICY chartlog_screenshots_update_own
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'chartlog-screenshots'
    AND (storage.foldername(name))[1] = 'users'
    AND (storage.foldername(name))[2] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'chartlog-screenshots'
    AND (storage.foldername(name))[1] = 'users'
    AND (storage.foldername(name))[2] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS chartlog_screenshots_delete_own ON storage.objects;
CREATE POLICY chartlog_screenshots_delete_own
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'chartlog-screenshots'
    AND (storage.foldername(name))[1] = 'users'
    AND (storage.foldername(name))[2] = (select auth.uid())::text
  );
