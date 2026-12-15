# Architecture: EvenSplit (a rebuild of Splitwise's core features)

## Stack

| layer | choice | why |
| --- | --- | --- |
| web | Next.js (App Router) + TypeScript + Tailwind CSS | Full-stack React with Server Actions, Route Handlers, SSR, and design tokens from `replica-design` |
| database | Postgres on Supabase (with Drizzle ORM) | Managed relational DB with ACID transactions for ledger math, RLS, and type-safe Drizzle queries |
| auth | Supabase Auth | Built-in email/password + Google OAuth, password reset, and clean linking to `users` table |
| payments | Stripe Checkout + Billing | Handles commercial Pro/team subscriptions; core settlements are manual ledger entries |
| email | Resend | Simple, reliable transactional emails for friend invites, expense alerts, and weekly digests |
| jobs | Vercel Cron | Zero-ops scheduled routes for recurring expenses and weekly balance digests |
| files | Supabase Storage | Managed object storage for user avatars (and optional receipt attachments later) |
| hosting | Vercel | Native Next.js hosting, preview deployments, and built-in cron triggers |

## Schema

Tables: 9 (`users`, `friendships`, `groups`, `group_members`, `categories`, `expenses`, `expense_shares`, `comments`, `activity_logs`).
Access rules: **Postgres Row Level Security (RLS)** on Supabase (via `current_app_user_id()`) paired with explicit membership/participant checks in the Drizzle data layer.

See [`replica/schema.sql`](schema.sql) for the full DDL, indexes, check constraints, and RLS policies.

Key database-level invariants:
- **Money as integer minor units:** `cost_cents`, `paid_cents`, and `owed_cents` use `bigint` + 3-char ISO `currency_code` to eliminate floating-point drift.
- **Canonical friendship pairs:** `friendships` enforces `user_a_id < user_b_id` with a unique index on `(user_a_id, user_b_id)` so duplicate A↔B rows cannot exist.
- **Idempotent expense creation:** `expenses` has a partial unique index on `(created_by_id, idempotency_key)` to prevent double-submit duplicates.
- **Ledger balance invariant:** Every expense insert/update runs inside a single Postgres transaction verifying `sum(paid_cents) == cost_cents` and `sum(owed_cents) == cost_cents`.

## API

### F01 — Onboarding & Groups
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| `POST /api/auth/claim-invites` | Links newly signed-up `auth.user` to any existing `invited` shadow user by email | Authenticated user | `{}` (uses verified session email) | `{ user, claimedGroupCount }` | F01 |
| `GET /api/groups` | Lists active groups for current user with net balance per group | Authenticated user | — | `{ groups[] }` | F01 |
| `POST /api/groups` | Creates group, adds creator + members (creating shadow users for unknown emails) | Authenticated user | `{ name, groupType, simplifyDebts, memberEmails[] }` | `{ group }` | F01 |
| `GET /api/groups/[id]` | Fetches group details, members, expenses, and simplified/raw debts | Group member | `id` | `{ group, members, balances, simplifiedTransfers, expenses }` | F01 |
| `PATCH /api/groups/[id]` | Updates group name, type, or `simplifyDebts` flag | Group member | `{ name?, groupType?, simplifyDebts? }` | `{ group }` | F01, F05 |
| `POST /api/groups/[id]/members` | Adds a member by email or userId | Group member | `{ email }` | `{ member }` | F01 |
| `DELETE /api/groups/[id]/members/[userId]` | Removes member (blocked if member has non-zero balance in group) | Group member | `id, userId` | `{ ok: true }` | F01 |
| `DELETE /api/groups/[id]` | Soft-deletes group (`deleted_at`) | Group member | `id` | `{ group }` | F01 |
| `POST /api/groups/[id]/restore` | Restores a soft-deleted group | Group member | `id` | `{ group }` | F01 |

### F02 & F03 — Expenses & Friends
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| `GET /api/dashboard` | Returns total net balance, owed/owing lists, and active friend/group summaries | Authenticated user | — | `{ netByCurrency, friends[], groups[] }` | F02, F03 |
| `GET /api/friends` | Lists accepted and pending friends with net balances | Authenticated user | — | `{ friends[] }` | F03 |
| `POST /api/friends` | Invites a friend by email (creates shadow user + pending friendship if new) | Authenticated user | `{ email, firstName? }` | `{ friendship, friend }` | F03 |
| `GET /api/friends/[id]` | Returns direct balance, per-group breakdown, and shared expenses with friend | Authenticated user | `id` | `{ friend, groupBreakdown[], expenses[] }` | F03 |
| `POST /api/expenses` | Validates split math, inserts `expenses` + `expense_shares` + `activity_logs` in one transaction | Group member or participant | `{ groupId?, description, costCents, currencyCode, splitMethod, expenseDate, categoryId?, notes?, repeatInterval?, idempotencyKey, shares[] }` | `{ expense }` | F02, F03 |
| `GET /api/expenses` | Lists/searches all expenses visible to user (`?q=&groupId=&friendId=&cursor=`) | Authenticated user | query params | `{ expenses[], nextCursor }` | F02, F07 |

### F04 — Settle Up
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| `POST /api/settlements` | Records a manual payment (`is_payment = true`, `split_method = 'settlement'`) between payer and recipient | Payer, recipient, or group member | `{ groupId?, payerId, recipientId, amountCents, currencyCode, expenseDate, notes?, idempotencyKey }` | `{ settlement }` | F04 |

### F06 — Expense Detail, Comments, Edit, Delete, Restore
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| `GET /api/expenses/[id]` | Returns full expense breakdown, shares, and comments | Participant or group member | `id` | `{ expense, shares[], comments[] }` | F06 |
| `PATCH /api/expenses/[id]` | Replaces expense fields and `expense_shares` atomically, logs `expense_updated` | Participant or group member | `{ description?, costCents?, shares?, ... }` | `{ expense }` | F06 |
| `DELETE /api/expenses/[id]` | Soft-deletes expense (`deleted_at`) and logs `expense_deleted` | Participant or group member | `id` | `{ expense }` | F06 |
| `POST /api/expenses/[id]/restore` | Clears `deleted_at` and logs `expense_restored` | Participant or group member | `id` | `{ expense }` | F06 |
| `POST /api/expenses/[id]/comments` | Adds a comment to an expense and logs `comment_added` | Participant or group member | `{ content }` | `{ comment }` | F06 |
| `DELETE /api/expenses/[id]/comments/[commentId]` | Soft-deletes own comment | Comment author | `id, commentId` | `{ ok: true }` | F06 |

### F07 — Activity, Settings & Export
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| `GET /api/activity` | Returns paginated global `activity_logs` visible to the user | Authenticated user | `?cursor=&filter=` | `{ items[], nextCursor }` | F07 |
| `GET /api/account` | Returns current user profile and notification settings | Authenticated user | — | `{ user }` | F07 |
| `PATCH /api/account` | Updates name, avatar, default currency, or email notification prefs | Authenticated user | `{ firstName?, lastName?, defaultCurrency?, emailNotifications? }` | `{ user }` | F07 |
| `GET /api/export/csv` | Streams CSV of user's expenses (all or by `groupId`) | Authenticated user | `?groupId=` | `text/csv` download | F07 |
| `DELETE /api/account` | Anonymizes/deletes personal data when all balances are zero | Authenticated user | `{ confirm: true }` | `{ ok: true }` | F07 |

**Webhooks in:**
- `POST /api/webhooks/stripe` — verifies Stripe signature, updates commercial subscription status (for future Pro tier).

**Webhooks out:** None in v1.

**Jobs (Vercel Cron):**
- `POST /api/cron/recurring-expenses` (daily at `01:00 UTC`): clones due `expenses` where `next_repeat_at <= now()`, advances `next_repeat_at`, and writes `activity_logs`.
- `POST /api/cron/weekly-digest` (Mondays at `09:00 UTC`): sends summary balance emails via Resend to users with `weekly_summary = true`.

## The parts that bite

- **Time zones & DST:** Store `expense_date`, `created_at`, and `next_repeat_at` as UTC `timestamptz`; format dates in the user's browser locale and treat "expense date" as a calendar date (`YYYY-MM-DD` normalized to noon UTC) so timezone offsets never shift a bill to yesterday.
- **Idempotency:** Double-clicks and flaky mobile networks will retry `POST /api/expenses` and `POST /api/settlements`; client generates a UUID `idempotencyKey` per modal open, enforced by `expenses_idempotency_uidx`. Stripe webhook handler tracks processed `event.id`s.
- **Race conditions:** Two group members editing or deleting the same expense concurrently, or settling up while an expense is added; wrap share replacements in `SELECT ... FOR UPDATE` transactions and use optimistic `updated_at` checks on `PATCH /api/expenses/[id]`.
- **Rounding & penny drift:** Dividing `$10.00` by 3 leaves 1 cent; distribute remainder cents deterministically (e.g., 1 cent each to the first `remainder` participants sorted by `user_id`, excluding the payer or rotating) and assert `sum(owed_cents) === cost_cents` before commit.
- **Rate limits:** Protect `/api/friends`, `/api/groups`, and `/api/auth/*` with Upstash/middleware rate limiting so invite emails cannot be abused as spam relays.
- **File size limits:** Cap avatar uploads in Supabase Storage at 2 MB (`image/jpeg`, `image/png`, `image/webp`) with signed upload URLs.
- **Search:** `GET /api/expenses?q=` uses Postgres `ILIKE` / `pg_trgm` trigram index on `expenses.description` — fast enough without Elasticsearch.
- **Realtime:** Standard fetch + Next.js `revalidatePath` / optimistic UI for v1; Supabase Realtime can subscribe to `expenses` by `group_id` later if live multi-user updates are needed.
- **Email deliverability:** Configure SPF, DKIM, and DMARC on the sending domain in Resend before launching invites.
- **Multi-tenancy:** Group/expense isolation is enforced at both Postgres RLS and Drizzle query layers; never trust client-supplied `userId` for `created_by_id`.
- **GDPR deletion:** Deleting an account must preserve ledger integrity for other group members — block deletion if non-zero balances exist (or require settling), then anonymize `users` (`Deleted User`, scrub email/avatar) rather than cascading-deleting shared `expense_shares`.

## Build order

1. **Vertical slice (proves the stack):**
   - Screens: `S02` (Sign Up), `S03` (Log In), `S04` (Dashboard), `S05` (Group Detail), `S06` (Create Group), `S08` (Add Expense — equal split only), `S09` (Settle Up — manual)
   - Tables: `users`, `groups`, `group_members`, `expenses`, `expense_shares`
   - Routes: `POST /api/auth/claim-invites`, `GET/POST /api/groups`, `GET /api/groups/[id]`, `GET /api/dashboard`, `POST /api/expenses`, `POST /api/settlements`
2. **Must-haves (by area):**
   - **Friends & Invites (`S07`):** `friendships` table, `GET/POST /api/friends`, `GET /api/friends/[id]`, shadow-user invite emails via Resend
   - **Full Split Engine (`S08`):** exact, percentage, shares, adjustment, multi-payer, penny-exact remainder allocation
   - **Debt Simplification (`S05`, `S06`):** per-currency min-cash-flow graph algorithm + `PATCH /api/groups/[id]` toggle
   - **Edit / Delete / Restore (`S10`):** `GET/PATCH/DELETE /api/expenses/[id]`, `POST /api/expenses/[id]/restore`, undo toast
3. **Should-haves & Could-haves:**
   - **Categories, Notes & Comments (`S08`, `S10`):** `categories` seed, `comments` table & routes
   - **Activity & Search (`S11`, `S12`):** `activity_logs` table, `GET /api/activity`, `GET /api/expenses`
   - **Settings, Recurring & Export (`S13`):** `GET/PATCH/DELETE /api/account`, `GET /api/export/csv`, Vercel Cron `/api/cron/recurring-expenses`
   - **Could-haves:** multi-currency balance display, spending charts, saved default splits
4. **Fixes from `/replica-entrepreneur`:**
   - Reserved for UX pain points and differentiation gaps surfaced after reviewing real Splitwise user complaints.
