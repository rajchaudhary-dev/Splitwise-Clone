# Backend Checklist (`replica/backend.md`)

## Environment & Keys

All variables are listed in [`.env.example`](../.env.example). Create `.env.local` with your Supabase and `CRON_SECRET` keys.

## Database & Migrations

- **Schema:** [`src/db/schema.ts`](../src/db/schema.ts) + [`replica/schema.sql`](schema.sql) (Postgres RLS + integer minor-unit money + UTC `timestamptz`).
- **Drizzle config:** [`drizzle.config.ts`](../drizzle.config.ts). Run `npx drizzle-kit push` or apply `replica/schema.sql` to initialize Supabase Postgres.
- **Seed:** [`src/db/seed.ts`](../src/db/seed.ts) seeds categories and sample fake users/groups/expenses (`npx tsx src/db/seed.ts`).
- **Backups:** Enable Supabase automated daily backups before production launch.

## Auth

- **Provider:** Supabase Auth (`src/lib/supabase/server.ts`) with http-only cookies.
- **Invite claiming:** `POST /api/auth/claim-invites` links newly registered `auth.users` to any pre-existing `invited` shadow user by email.
- **Account deletion:** `DELETE /api/account` verifies all balances are zero (`409` if unsettled) and anonymizes PII while preserving shared group ledger math.

## Payments & Feature Access

- **No paywall:** Stripe is not used; all features are available to all users.

## Email & Background Jobs

- **Email:** Resend is disabled; invited friends claim their pending balances automatically upon signing up with their email address.
- **Jobs:** [`vercel.json`](../vercel.json) schedules `/api/cron/recurring-expenses` (`0 1 * * *`), gated by `CRON_SECRET`.

## Security Checklist

- [x] Secrets only in env vars, `.env*` in `.gitignore`, nothing in client bundles
- [x] Input validated on the server with `zod` on every write route (`/api/groups`, `/api/expenses`, `/api/settlements`, `/api/account`)
- [x] Authorisation checked on every read and write via `requireAppUser()` + group/expense membership checks + Supabase RLS policies
- [x] Rate limits (`src/lib/rate-limit.ts`) on invite-claiming, group creation, and expense creation
- [ ] Uploads: configure Supabase Storage 2 MB / image-only bucket policy when enabling custom avatar uploads
- [x] No user data in URLs or server error logs
- [x] Dependencies audited (`npm audit` run; 6 transitive advisories in `drizzle-kit`/`next` dev/framework deps)
- [ ] Privacy policy lists every processor (Supabase, Vercel) — to be added in `/replica-launch`
