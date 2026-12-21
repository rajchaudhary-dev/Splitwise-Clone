# EvenTab

A minimal, reliable group expense splitter in ₹ (integer paise). Built with Next.js (App Router), TypeScript, Tailwind CSS, and Supabase (Auth + PostgreSQL with Row Level Security).

## Features

- **Email Auth**: Sign up, log in, and log out via Supabase Auth (`@supabase/ssr`).
- **Groups & Expiring Invite Links**: Create groups and invite members via random, revocable, expiring invite links (`/join/[token]`).
- **Single-Payer Expenses**: Add, edit, and delete expenses split **equally**, by **exact ₹ amounts**, or by **percentage**, with deterministic paise remainder allocation.
- **Per-Group Balances & Debt Simplification**: Live net balances computed from expenses and settlements, with greedy $O(N \log N)$ "who pays whom" simplification.
- **Settle Up**: Record full or partial settlements in the group ledger (no real payment processing).
- **Activity & Settings**: Group activity feed and editable profile name.
- **Light & Dark Mode**: Restrained fintech theme responsive across mobile (`360px`), tablet (`768px`), and desktop (`1440px`).

## Environment Variables

Create `.env.local` from `.env.example`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-or-publishable-key>
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser or client bundle.

## Database Migrations

1. Apply [supabase/migrations/0001_eventab_schema.sql](supabase/migrations/0001_eventab_schema.sql) in the Supabase SQL Editor (or via Supabase CLI/MCP).
2. Ensure `revoke_anon_rpc_execute` and `protect_group_owner_from_removal` are applied (all tables have RLS enabled, `group_member_balances` uses `security_invoker = true`, and multi-table writes run through `SECURITY DEFINER` RPCs with `SET search_path = public, pg_temp`).

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Production build
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run split-rounding, debt-simplification, and cross-group RLS tests
