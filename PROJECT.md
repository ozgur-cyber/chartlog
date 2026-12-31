# Project: ChartLog — Netlify Deployment & Live Supabase Database Integration

## Architecture
- **Application**: ChartLog — Multi-user, 100% Turkish, USD-denominated Trading Journal web application built with Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript, Tailwind CSS v4, Recharts, and Lucide Icons.
- **Database & Auth Backend (Option B1 — Confirmed by User)**:
  - Live Supabase project: `ozgur-cyber's Project` (`ref`: `nzmyjsdvyxqroxmgrbth`, region `eu-west-1`, Postgres 17).
  - Strictly isolated schema namespace in `public`: 5 `chartlog_*` prefixed tables (`chartlog_profiles`, `chartlog_accounts`, `chartlog_playbooks`, `chartlog_tags`, `chartlog_trades`) + dedicated private Storage bucket `chartlog-screenshots`. Existing `public.kare_downloads` table MUST remain completely untouched.
  - Authentication: Supabase Email/Password Auth (`@supabase/supabase-js` pinned version) using `NEXT_PUBLIC_SUPABASE_URL` and modern publishable key `NEXT_PUBLIC_SUPABASE_ANON_KEY` (`sb_publishable_...`), with Demo Mode preserved when env vars are unset or explicitly chosen.
  - Server-side Postgres helpers (no `service_role` key exposed or required):
    - `public.chartlog_is_username_available(p_username text)` (`SECURITY DEFINER`, `SET search_path = public`, executable by `anon, authenticated`) — checks case-insensitive username availability without exposing PII.
    - `public.chartlog_handle_new_user()` (`AFTER INSERT ON auth.users`, guarded by `raw_user_meta_data->>'app' = 'chartlog'`) + idempotent `public.chartlog_ensure_user_setup(p_username text)` (`SECURITY DEFINER`, executable by `authenticated`) — atomically creates profile, default trading account (`Ana İşlem Hesabı`, `$10,000`), and 18 default tags.
    - `public.chartlog_delete_my_account()` (`SECURITY DEFINER`, `SET search_path = public, auth`, executable by `authenticated` only) — deletes all caller's `chartlog_*` data and `auth.users` row after client-side password re-verification and Storage object cleanup.
- **Hosting & CD**:
  - Netlify site `chartlog-journal` (`siteId`: `ecab08c0-5d4f-4d62-a638-16bc00acd6ea`, URL: `https://chartlog-journal.netlify.app`), already provisioned with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - GitHub repository `ozgur-cyber/chartlog` created & pushed via `gh` CLI, ready for 2-click Netlify GitHub linking.
  - `netlify.toml` configured for Next.js 16 (`command = "npm run build"`, `publish = ".next"`, `NODE_VERSION = "22"`, `SECRETS_SCAN_OMIT_KEYS = "NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY"`), without pinning `@netlify/plugin-nextjs` and without an SPA catch-all redirect.

## Feature Inventory
Every Survey & user-request feature is assigned to a milestone (none unassigned).

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Isolated Supabase SQL Schema & RLS | 5 `chartlog_*` tables (`profiles`, `accounts`, `playbooks`, `tags`, `trades`), constraints, indexes, `updated_at` triggers, strict owner-only RLS (`TO authenticated`, `(select auth.uid())`), `kare_downloads` untouched | M1 | User Decision + Survey 1/3 |
| 2 | Secure Postgres RPCs & Auto-Seeding | `chartlog_is_username_available`, `chartlog_handle_new_user` trigger (guarded by `app='chartlog'`), `chartlog_ensure_user_setup`, `chartlog_delete_my_account` with immutable `search_path` | M1 | Survey 1/3 + Directive |
| 3 | Private Storage Bucket & RLS | `chartlog-screenshots` bucket (private, 10 MB max, image MIME whitelist) + `storage.objects` `SELECT/INSERT/UPDATE/DELETE` owner-only RLS for `users/{uid}/trades/*` + signed URL hydration | M1 | Survey 1/3 + Directive |
| 4 | Supabase Client, Auth, DB & Storage Adapter | `src/lib/supabase/{client,auth,db,storage}.ts` implementing full ChartLog contract, Turkish error localization, numeric coercion, email-confirmation-safe signup, Demo Mode compatibility | M1 | Survey 1/3 |
| 5 | Consumer & UI Integration | Update `AuthContext.tsx`, `DataContext.tsx`, `TradeFormModal.tsx`, `giris`, `kayit`, `sifre-sifirla`, `profil`, `page.tsx`, `package.json` (`@supabase/supabase-js` pinned, `firebase` removed) | M1 | Survey 1/3 |
| 6 | Netlify Next.js 16 & Repo Hygiene Config | Schema-valid `netlify.toml` (Node 22, `SECRETS_SCAN_OMIT_KEYS`, no pinned plugin, no SPA catch-all), `.gitignore` (`.agents/`, `.netlify`, `.firebase/`, `!.env.example`, `.env*.local`), updated `.env.example`, local `.env.local` (gitignored) | M1 | Survey 1/2/3 |
| 7 | Parent MCP Migration Application & Advisor Check | Apply `20261226000001_chartlog_init.sql` to `nzmyjsdvyxqroxmgrbth` via Parent Supabase MCP + pass `get_advisors` (`security` & `performance`) | M2 | Directive |
| 8 | Live Supabase E2E Verification & GitHub Push | Verify live `next start` against real Supabase DB across all 6 opaque-box E2E gates (routes, live mode, signup/seeding/login, CRUD + hard reload + storage, multi-tenant RLS isolation, cleanup), create & push `ozgur-cyber/chartlog` | M2 | Survey 2/3 + Directive |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|--------------|--------|
| M1 | Supabase Migration, Backend Adapter & Netlify Config | SQL migration file (`20261226000001_chartlog_init.sql` applied cleanly via MCP, 0 advisor warnings), `src/lib/supabase/*`, consumer updates, `netlify.toml`, `.gitignore`, `.env.example`, `.env.local`, `tsc`/`eslint`/`next build` 0 errors | none | DONE |
| M2 | Live DB Migration Sync, E2E Verification & GitHub Push | Live Supabase auth/CRUD/storage/RLS verification against `nzmyjsdvyxqroxmgrbth`, full 5-agent verification wave (2 Reviewers + 2 Challengers + 1 Forensic Auditor), GitHub repo creation & push (`ozgur-cyber/chartlog`), test user cleanup | M1 | IN_PROGRESS |

## Interface Contracts

### `src/lib/supabase/client.ts` ↔ Consumers
- Exports:
  - `supabase: SupabaseClient | null`
  - `isSupabaseConfigured: boolean` (checks non-empty `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, excluding placeholder strings)
  - `SUPABASE_SCREENSHOT_BUCKET = 'chartlog-screenshots'`

### `src/lib/supabase/auth.ts` ↔ `AuthContext.tsx` & Auth Pages (`/giris`, `/kayit`, `/sifre-sifirla`, `/profil`)
- Exports:
  - `validateUsernameFormat(username: string): string | null` (same regex `^[a-zA-Z0-9._-]{3,30}$`)
  - `checkUsernameAvailable(username: string): Promise<boolean>` (calls RPC `chartlog_is_username_available`)
  - `getUserProfile(uid: string): Promise<UserProfile | null>`
  - `registerWithEmail(email: string, password: string, username: string): Promise<{ user: User; profile: UserProfile; needsEmailConfirmation: boolean }>`
  - `loginWithEmail(email: string, password: string): Promise<User>`
  - `logoutCurrentUser(): Promise<void>`
  - `sendPasswordReset(email: string): Promise<void>`
  - `resendVerification(email?: string): Promise<void>`
  - `changeUsername(uid: string, oldUsername: string, newUsername: string): Promise<string>`
  - `changeUserPassword(email: string, currentPassword: string, newPassword: string): Promise<void>`
  - `deleteAccountCompletely(uid: string, email: string, currentPassword: string): Promise<void>`
  - `getAuthErrorMessage(err: unknown): string` (100% Turkish localized error messages for Supabase Auth & Postgres error codes)
- Note on `AuthContext`: Expose `backendReady` (and keep `firebaseReady` alias or update all consumers cleanly — update consumers to `backendReady` for clarity while keeping zero broken references).

### `src/lib/supabase/db.ts` ↔ `DataContext.tsx`
- Exact functional parity with previous `db.ts` signatures:
  - Accounts: `getAccounts(uid)`, `createAccount(uid, data)`, `updateAccount(uid, id, data)`, `deleteAccount(uid, id)`
  - Trades: `getTrades(uid)` (hydrates fresh signed URLs when `screenshotPath` is present), `createTrade(uid, data)`, `updateTrade(uid, id, data)`, `deleteTrade(uid, id)`, `batchImportTrades(uid, trades)`
  - Tags: `getTags(uid)`, `createTag(uid, data)`, `updateTag(uid, id, data)`, `deleteTag(uid, id)`
  - Playbooks: `getPlaybooks(uid)`, `createPlaybook(uid, data)`, `updatePlaybook(uid, id, data)`, `deletePlaybook(uid, id)`
- All numeric columns explicitly coerced via `Number(...)` (handling `null` properly) and all timestamps returned as ISO-8601 strings matching `src/types/index.ts`.

### `src/lib/supabase/storage.ts` ↔ `TradeFormModal.tsx` & `DataContext.tsx`
- `uploadTradeScreenshot(uid: string, file: File, isDemo: boolean): Promise<{ url: string; path: string }>`
  - Validates MIME (`image/png`, `image/jpeg`, `image/jpg`, `image/webp`, `image/gif`) and size (`<= 10 MB`).
  - Demo mode: `FileReader.readAsDataURL` with `path: demo/...`.
  - Live mode: uploads to `users/${uid}/trades/${Date.now()}-${sanitized}` in `chartlog-screenshots` and returns signed URL (`createSignedUrl(path, 3600)`) + `path`.
- `deleteTradeScreenshot(path: string, isDemo: boolean): Promise<void>`
- `deleteAllUserScreenshots(uid: string): Promise<void>` (for clean account deletion).

## Code Layout
- `/home/antigravity/chartlog/supabase/migrations/20261226000001_chartlog_init.sql` — Postgres DDL, RLS, RPCs, trigger, Storage bucket & policies
- `/home/antigravity/chartlog/src/lib/supabase/{client,auth,db,storage}.ts` — Backend adapter modules
- `/home/antigravity/chartlog/src/context/{AuthContext,DataContext}.tsx` — React state & Live/Demo routing
- `/home/antigravity/chartlog/src/app/{page,giris/page,kayit/page,sifre-sifirla/page,(app)/profil/page}.tsx` — Auth/Profile/Landing UI
- `/home/antigravity/chartlog/src/components/trades/TradeFormModal.tsx` — Trade modal + screenshot upload
- `/home/antigravity/chartlog/netlify.toml` — Netlify Next.js 16 build config
- `/home/antigravity/chartlog/.gitignore` — Excludes `.agents/`, `.netlify`, `.firebase/`, `.env*` while keeping `!.env.example`
- `/home/antigravity/chartlog/.env.example` — Documented Supabase public env vars
- `/home/antigravity/chartlog/.env.local` — Local live Supabase env vars (STRICTLY gitignored)
- `/home/antigravity/chartlog/.agents/teamwork/` — Agent metadata ONLY (never source/tests/data, never committed/deployed)
