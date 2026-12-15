# SquareUp

A full-stack, responsive shared-expense ledger for groups, roommates, and trips. Built with Next.js (App Router), TypeScript, Tailwind CSS, Drizzle ORM, and Supabase (Auth + PostgreSQL with Row Level Security).

## Features

- **Groups & Direct Friends:** Organize shared expenses in groups (Home, Trip, Couple, Other) or 1-on-1 with friends.
- **Shadow Invite Claiming:** Log expenses against an email before the recipient registers; balances are claimed automatically on signup.
- **5 Split Modes + Multi-Payer:** Equal, Exact, Percentage, Shares, and Adjustment (`+/-`) splits with deterministic minor-unit (integer cents) remainder allocation.
- **Debt Simplification:** Per-currency greedy minimum-cash-flow algorithm collapses multi-person chains into the fewest transfers without altering net balances.
- **Full Ledger Controls:** Edit, soft-delete with Undo toast, restore, comment threads, global activity audit feed, search, and CSV export.
- **Multi-Currency:** Track balances per ISO 4217 currency with zero floating-point drift.

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend / DB:** Next.js Route Handlers, Zod validation, Drizzle ORM, PostgreSQL (Supabase) with RLS
- **Auth:** Supabase Auth (Email/Password, Google OAuth, password reset) with local demo-workspace fallback
- **Testing:** Node native test runner (`tests/ledger.test.mts`, `tests/routes.test.mjs`) + Playwright & axe-core specs (`e2e/flows.spec.ts`)

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env.local
   ```

   Fill in your Supabase credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`) and `CRON_SECRET`. *(The app also includes a local demo workspace at `/dashboard` when running without Supabase keys.)*

3. **Apply database schema**

   Run `replica/schema.sql` in the Supabase SQL Editor or push with Drizzle:

   ```bash
   npx drizzle-kit push
   ```

4. **Run locally**

   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Create production build
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run ledger unit tests and live HTTP route checks
