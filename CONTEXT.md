# EvenTab — Application Context

EvenTab is a group expense-splitting web application built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, and **Supabase (Auth + PostgreSQL with Row Level Security)**. All monetary amounts are stored as **integer paise (`bigint`)** and displayed in **Indian Rupees (`₹`)**.

---

## 1. Pages & Routes

| Route | File | Access | Purpose |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Public | Landing page with hero, dark-surface `Goa Trip` ledger specimen, integer-paise split example, and feature summary. |
| `/login` | `src/app/login/page.tsx` | Public (redirects to `/dashboard` if signed in) | Email + password login with inline validation, `?next=` redirect preservation, and double-submit guard. |
| `/signup` | `src/app/signup/page.tsx` | Public (redirects to `/dashboard` if signed in) | Email + password + full name sign-up; handles immediate session or email-confirmation flow and `?next=` redirect. |
| `/auth/callback` | `src/app/auth/callback/route.ts` | Public | Exchanges Supabase Auth `code` for a session cookie and redirects to `next` (default `/dashboard`). |
| `/dashboard` | `src/app/dashboard/page.tsx` | Protected | Displays one overall net balance across all groups and a list of your groups with your net `₹` balance in each, plus **New group** modal trigger. |
| `/groups/[id]` | `src/app/groups/[id]/page.tsx` | Protected (group members only) | Side-by-side desktop / stacked mobile group ledger: **Expenses** list (click any row to edit/delete), **Balances** (simplified "who pays whom" transfers + member net + recent settlements), **Add expense**, **Settle up**, and **Members & invites** modal. |
| `/join/[token]` | `src/app/join/[token]/page.tsx` | Public preview, auth required to join | Previews group name and member count via `get_invite_preview`; handles invalid/expired/revoked tokens; prompts logged-out users to log in or sign up with `?next=/join/[token]`, or joins via `join_group_by_invite`. |
| `/activity` | `src/app/activity/page.tsx` | Protected | Chronological feed of group events (`All`, `Expenses`, `Settlements` filters) with `₹` amounts and links to each group. |
| `/settings` | `src/app/settings/page.tsx` | Protected | Displays email (read-only), allows updating `profiles.full_name`, and provides **Log out**. |
| `/account/settings` | `src/app/account/settings/page.tsx` | Protected | Server-side redirect to `/settings`. |

---

## 2. Features

### Authentication & Route Protection
- Email sign-up, log-in, and log-out powered by Supabase Auth (`@supabase/ssr`).
- `src/middleware.ts` refreshes session cookies on every request and redirects unauthenticated visitors on `/dashboard`, `/groups/*`, `/activity`, `/settings`, and `/account/*` to `/login?next=...`.
- Automatic profile creation on signup via Postgres trigger `on_auth_user_created` (`public.handle_new_user()`).

### Groups & Role Protection
- Create a group (`create_group_with_owner` RPC) — atomically creates the group, assigns the creator as `owner` in `group_members`, and logs `group_created` in `activity`.
- Rename a group (group members via RLS `UPDATE` policy).
- Remove non-owner members (`remove_group_member` RPC):
  - Only the group `owner` can remove other members.
  - The group `owner` cannot be removed.
  - Any member with a non-zero net balance (`net_paise <> 0`) cannot be removed.

### Expiring Invite Links
- Group members can generate random 24-byte hex invite tokens (`invites` table, default 7-day expiry), copy the `/join/[token]` URL, or revoke active links.
- Non-members can preview safe metadata (`group_name`, `member_count`) via `get_invite_preview(p_token)` without accessing any group expenses or member details.
- Authenticated users join via `join_group_by_invite(p_token)` RPC, which validates token existence, non-revocation, and expiry before adding membership and logging `member_joined`.

### Single-Payer Expenses & Split Modes
- Add, edit, and delete single-payer expenses (`upsert_expense` and `delete_expense` RPCs).
- **Split modes** (`src/lib/ledger.ts` `computeSplits`):
  - **Equal**: divides `amount_paise` equally; distributes leftover paise 1 paisa at a time in deterministic `userId` ascending order.
  - **Exact (`₹`)**: custom per-participant amounts in paise; validated to sum exactly to `amount_paise`.
  - **Percent (`%`)**: percentages summing to `100%` (within `0.01%`), floored to integer paise with deterministic remainder allocation.
- All expense writes validate group membership, non-negative splits, and `sum(splits) === amount_paise` inside Postgres.

### Live Balances & Debt Simplification
- Balances are never stored manually; they are computed live in `public.group_member_balances` (`WITH (security_invoker = true)`) from `expenses`, `expense_splits`, and `settlements`.
- Greedy $O(N \log N)$ `simplifyDebts()` in `src/lib/ledger.ts` collapses group net balances into at most $N - 1$ "who pays whom" transfers while preserving every member's exact net balance.

### Settle Up (Recorded Only)
- Full or partial settlements recorded via `record_settlement` RPC (no real payment processing).
- Clicking any simplified transfer row pre-fills payer, recipient, and `₹` amount in `SettleUpModal`.
- Recent settlements are displayed in the group Balances panel and reflected immediately in `group_member_balances` and Dashboard totals.

### Activity Feed
- Automatic audit entries written by atomic RPCs (`group_created`, `member_joined`, `member_removed`, `expense_added`, `expense_updated`, `expense_deleted`, `settlement_recorded`).
- Filterable by `All`, `Expenses`, and `Settlements` on `/activity`.

---

## 3. Database Schema, RLS & RPCs (`supabase/migrations/0001_eventab_schema.sql`)

- **Tables (all RLS enabled)**: `profiles`, `groups`, `group_members`, `invites`, `expenses`, `expense_splits`, `settlements`, `activity`.
- **View**: `group_member_balances` (`security_invoker = true`).
- **Helper**: `is_group_member(p_group_id, p_user_id)` (`SECURITY DEFINER`, `SET search_path = public, pg_temp`) for non-recursive RLS checks.
- **RPCs (`SECURITY DEFINER`, `SET search_path = public, pg_temp`, `anon` revoked except `get_invite_preview`)**:
  - `create_group_with_owner(p_name)`
  - `get_invite_preview(p_token)`
  - `join_group_by_invite(p_token)`
  - `upsert_expense(p_expense_id, p_group_id, p_description, p_amount_paise, p_paid_by, p_split_type, p_expense_date, p_splits)`
  - `delete_expense(p_expense_id)`
  - `record_settlement(p_group_id, p_from_user_id, p_to_user_id, p_amount_paise, p_note)`
  - `remove_group_member(p_group_id, p_user_id)`

---

## 4. Shared Components, UI System & Tests

- **Layout & Navigation**: `src/components/AppShell.tsx` (desktop sidebar + mobile top bar + mobile bottom navigation bar), `src/components/BrandMark.tsx`.
- **Modals**: `src/components/CreateGroupModal.tsx`, `src/components/ExpenseModal.tsx`, `src/components/SettleUpModal.tsx`.
- **Primitives**: `src/components/ui/Button.tsx`, `Input.tsx`, `Modal.tsx`, `EmptyState.tsx`.
- **Design System**: `src/app/globals.css`, `src/app/layout.tsx`, `tailwind.config.mjs` — `Alumni Sans` (display), `Albert Sans` (UI/body), `JetBrains Mono` (tabular numbers), light & dark mode (`prefers-color-scheme`), keycap button shadows, `ks-rise` entrance animations, and `prefers-reduced-motion` support.
- **Core Libraries**: `src/lib/ledger.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`.
- **Tests**:
  - `tests/ledger.test.mts` — `parseToPaise`, deterministic split rounding, exact/percent validation, and `simplifyDebts`.
  - `tests/rls.test.mjs` — unauthenticated/cross-group RLS isolation and RPC authorization checks against Supabase.
- **Scripts**: `npm run dev`, `npm run build`, `npm run typecheck`, `npm test`.
