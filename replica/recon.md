# Recon map: Splitwise (Web app — responsive, mobile-friendly)

Scope: Core loop — groups, friends, add/split expenses (equal, exact, percentage, shares, adjustment, multiple payers), simplify debts, settle up, and essential account/activity views.
For: A commercial product to sell / launch publicly.
Date: 2026-12-15

> **Terms & Clean-Room Notice:** Splitwise's Terms of Use and API Terms of Use explicitly prohibit using Splitwise software, materials, or logged-in account data to build a competing product or reverse-engineer their code/endpoints. Accordingly, this recon map is compiled **strictly from public sources** (marketing pages, public Help Center, public API v3.0 documentation, and public app store listings) without logging into any account, scraping, or inspecting proprietary bundles.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | marketing site | https://www.splitwise.com/ | Positioning, core loop pitch, supported platforms |
| 2 | pricing & Pro page | https://www.splitwise.com/pro | Feature gating (daily expense limit vs Pro, receipt scanning, charts, FX, saved splits) |
| 3 | help center | https://kb.splitwise.com/ | Splitting methods, Simplify Debts behavior, Settle Up flows, recurring expenses |
| 4 | public API docs | https://dev.splitwise.com/ | v3.0 REST resources (users, groups, expenses, friends, comments, notifications, currencies, categories) |
| 5 | terms of service | https://www.splitwise.com/terms | Restrictions on competing products, reverse engineering, and data use |
| 6 | app store listing | https://play.google.com/store/apps/details?id=com.Splitwise.SplitwiseMobile | Public feature summary and UI flow overview |

## Core loop

Friends, roommates, or travel groups log shared bills with flexible splits, let the ledger automatically calculate and simplify who owes whom, and record settlements to zero out balances.

## Screens

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Landing Page | `/` | Explain value prop, show split-expense preview, convert visitors to sign up | TopNav, Hero, FeatureCards, PricingComparison, Footer, PrimaryCTA | default, mobile |
| S02 | Sign Up | `/signup` | Create an account via email/password or OAuth; accept pending group/friend invite | AuthForm, Input, CurrencySelect, OAuthButton, TermsCheckbox | empty, filled, validation error, invite-prefilled, loading |
| S03 | Log In & Password Reset | `/login`, `/forgot-password` | Authenticate existing users and recover passwords | AuthForm, Input, OAuthButton, InlineAlert | empty, filled, invalid-credentials error, reset-sent, loading |
| S04 | Dashboard (All Balances) | `/dashboard` | Central hub showing total net balance, who owes you, and who you owe across all friends/groups | SidebarNav, BalanceSummaryCard, BalanceListItem, ActionBar (Add Expense, Settle Up), RightPanel | empty (no balances), loading, filled (owes/owed), settled-up, error, mobile |
| S05 | Group Detail | `/groups/:id` | View group net balances, group expense ledger, members, and Simplify Debts status | SidebarNav, GroupHeader, ExpenseRow, MemberBalanceSidebar, ActionBar, SimplifyDebtsBadge | empty (new group), loading, filled, settled-up, error, mobile |
| S06 | Create / Edit Group | `/groups/new` or `/groups/:id/settings` (modal/page) | Create a group, pick group type (Home, Trip, Couple, Other), add/remove members, toggle Simplify Debts | Input, GroupTypeSelector, MemberInviteList, ToggleSwitch, DangerButton (Delete Group) | empty, filled, duplicate/invalid email error, loading, delete-confirm |
| S07 | Friend Detail | `/friends/:id` | View direct balance with one friend, breakdown across shared groups vs non-group bills, and shared ledger | SidebarNav, FriendHeader, GroupBreakdownList, ExpenseRow, ActionBar | empty, loading, filled, settled-up, pending-invite, error, mobile |
| S08 | Add / Edit Expense Modal | Modal from S04, S05, S07 | Log or update a shared bill with payer(s), split method, category, date, and notes | ParticipantPicker, Input, AmountInput, CurrencySelect, PayerSelect, SplitMethodTabs, CategoryPicker, DatePicker, NotesField | empty, filled, split-sum-mismatch error, multi-payer, loading, mobile |
| S09 | Settle Up Modal | Modal from S04, S05, S07 | Record a cash/external payment between two people (full or partial) to reduce or clear a balance | PayerRecipientSwap, AmountInput, CurrencySelect, DatePicker, NotesField, PaymentMethodBadge | empty, filled, zero/negative amount error, loading, success |
| S10 | Expense Detail & Comments | `/expenses/:id` or expandable row on S05/S07 | Inspect exact payer/owed breakdown, edit/delete/restore expense, and post comments | ExpenseBreakdownCard, AuditMeta, CommentThread, EditDeleteButtons, Toast (Undo) | filled, deleted (with restore), editing-comment, error |
| S11 | Recent Activity | `/activity` | Global reverse-chronological audit feed of added, edited, deleted expenses, payments, and comments | SidebarNav, ActivityRow, FilterPills, Pagination | empty, loading, filled, error, mobile |
| S12 | All Expenses | `/all` | Unified chronological list of all expenses across groups and friends with basic filtering | SidebarNav, SearchInput, ExpenseRow, EmptyState | empty, loading, filled, no-search-results, mobile |
| S13 | Account & Notification Settings | `/account/settings` | Edit profile (name, email, avatar, default currency), notification preferences, data export, account deletion | ProfileForm, AvatarUploader, CurrencySelect, NotificationCheckboxes, ExportButton, DangerZone | filled, saved-toast, validation error, loading |

## Flows

```
F01 New user signs up and creates a first group
    S01 -> S02 -> S04 -> S06 -> S05
    happy path clicks: 6 (Sign up -> Submit -> Add group -> Name & type -> Add member -> Save)
    edge: email already registered, invalid invitee email, user leaves group name blank, invited friend has no account yet (shadow/pending user)

F02 Add and split an expense in a group
    S05 -> S08 -> S05
    happy path clicks: 5 (Add an expense -> Enter description & amount -> Pick split method if non-equal -> Save)
    edge: split amounts/percentages do not sum to 100% or total cost, rounding remainder (penny allocation), multiple payers, payer not in split, zero/negative cost, date in future

F03 Add a non-group expense with a friend
    S04 -> S08 -> S07
    happy path clicks: 5 (Add an expense -> Type friend name/email -> Description & amount -> Save)
    edge: friend not yet on platform (creates pending invite), expense in different currency than user default, duplicate submission

F04 Settle up a balance (manual payment recording)
    S05 (or S07) -> S09 -> S05 (or S07)
    happy path clicks: 4 (Settle up -> Confirm payer/recipient & amount -> Save)
    edge: partial settlement vs full settlement, settling in a group vs global friend balance, accidentally reversing payer/recipient, settling zero balance

F05 Toggle Simplify Debts in a group
    S05 -> S06 -> S05
    happy path clicks: 4 (Group settings gear -> Advanced/Simplify Debts toggle -> Save)
    edge: toggling off after partial settlements creates confusing pairwise edges; multi-currency debts cannot be simplified across different currencies without FX conversion

F06 Edit, comment on, delete, and restore an expense
    S05 -> S10 -> S08 (edit) or S10 (comment/delete) -> S05
    happy path clicks: 3 (Click expense -> Edit or Delete -> Confirm)
    edge: editing an expense after a settlement was recorded, deleting an expense and clicking Undo/Restore, concurrent edits by two group members

F07 Review recent activity and account settings
    S04 -> S11 -> S13
    happy path clicks: 3 (Recent Activity -> Account menu -> Settings -> Save)
    edge: changing default currency does not retroactively rewrite historical expenses; exporting CSV when user has 0 expenses
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary (brand), secondary, ghost, danger | default, hover, focus, disabled, loading | all |
| Input / AmountInput | text, email, password, currency-numeric | default, focus, error, disabled | S02, S03, S06, S08, S09, S13 |
| Modal / Drawer | centered modal (desktop), bottom sheet/full-screen (mobile) | closed, opening, open, submitting | S06, S08, S09 |
| SidebarNav | desktop fixed sidebar, mobile hamburger drawer | default, active-route, collapsed | S04, S05, S07, S11, S12, S13 |
| BalanceSummaryCard | 3-column summary (total balance, you owe, you are owed) | positive (green), negative (red/orange), settled (neutral), loading | S04, S05, S07 |
| BalanceListItem | owes-you, you-owe, settled | default, hover, expanded | S04, S05, S07 |
| ExpenseRow | standard expense, settlement payment, deleted (struck-through) | collapsed, expanded (S10), hover | S05, S07, S12 |
| SplitMethodTabs | equally, exact, percentage, shares, adjustment | active, inactive, error-badge | S08 |
| ParticipantPicker | multi-select chips (friends/groups) | empty, searching, selected, invite-new-email | S06, S08 |
| CategoryPicker | icon + label grid | default, selected | S08 |
| CurrencySelect | ISO 4217 code + symbol dropdown | default, open, disabled | S02, S08, S09, S13 |
| DatePicker | calendar popover | default, selected, disabled | S08, S09 |
| Toast / UndoBanner | success, error, info-with-undo | visible, auto-dismissing | S04, S05, S07, S10, S13 |
| EmptyState | illustration/icon + headline + primary CTA | default | S04, S05, S07, S11, S12 |

## Inferred data model

```
User        id, first_name, last_name, email, password_hash, avatar_url,
            default_currency (ISO 4217), locale, status (active | invited),
            created_at, updated_at
            evidence: S02, S13, API /get_current_user & /get_user/{id}
            confidence: high

Friendship  id, user_a_id, user_b_id, status (pending | accepted | removed), created_at
            evidence: S07, API /get_friends, /add_friend, /delete_friendship
            confidence: high

Group       id, name, group_type (home | trip | couple | other),
            simplify_debts (boolean), created_by_id, deleted_at, created_at, updated_at
            evidence: S05, S06, API /get_group/{id}, /create_group, /delete_group, /restore_group
            confidence: high

GroupMember id, group_id, user_id, role (member | admin), joined_at
            evidence: S05, S06, API /add_user_to_group, /remove_user_from_group
            confidence: high

Expense     id, group_id (nullable), description, cost (decimal/integer minor units),
            currency_code, category_id, date, notes, split_method (equal | exact | percent | shares | adjustment),
            is_payment (boolean), repeat_interval (none | weekly | fortnightly | monthly | yearly),
            created_by_id, updated_by_id, deleted_at, created_at, updated_at
            evidence: S08, S09, S10, API /get_expense/{id}, /create_expense, /delete_expense, /restore_expense
            confidence: high

ExpenseShare id, expense_id, user_id, paid_share (minor units), owed_share (minor units),
            net_balance (paid_share - owed_share)
            evidence: S08, S10, API /create_expense (users__i__paid_share, users__i__owed_share)
            confidence: high

Comment     id, expense_id, user_id, content, deleted_at, created_at
            evidence: S10, API /get_comments, /create_comment, /delete_comment
            confidence: high

ActivityLog id, actor_id, group_id (nullable), expense_id (nullable),
            action (expense_created | expense_updated | expense_deleted | expense_restored | payment_recorded | comment_added | group_created),
            metadata (json), created_at
            evidence: S11, API /get_notifications
            confidence: medium

Category    id, name, icon_key, parent_category_id (nullable)
            evidence: S08, API /get_categories
            confidence: high
```

Relationships:
- `User 1-n GroupMember n-1 Group`
- `User 1-n Friendship n-1 User`
- `Group 1-n Expense` (optional; `group_id` is null for direct friend expenses)
- `Expense 1-n ExpenseShare n-1 User`
- `Expense 1-n Comment n-1 User`
- `Expense n-1 Category`

## Feature matrix

See `features.csv`. Must: 18, should: 7, could: 4, skip: 4.

## Out of scope (cannot or should not be cloned)

- **Splitwise brand, name, logo, illustrations, and proprietary copy:** Must be replaced with original branding during `/replica-brand`.
- **Existing Splitwise user network & social graph:** Users cannot import Splitwise's live user directory; friendships start fresh or via user-initiated email invites.
- **Integrated payment rails (Venmo, PayPal, Splitwise Pay):** Regional partner integrations and regulated money-movement licences are skipped; settlement is recorded manually (or via own payment integration later if desired).
- **Automated bank/card transaction import (Plaid/US bank sync) & proprietary Pro OCR receipt scanning:** Excluded from the core loop slice; can be added later as third-party integrations if needed.

## Size

Screens: 13, flows: 7, entities: 9.
Hard parts:
1. **Debt simplification algorithm:** Minimum-cash-flow / greedy min-heap graph simplification per currency within a group without altering any member's net balance.
2. **Penny-exact multi-way split arithmetic:** Integer minor-unit (cents) math with deterministic remainder distribution so `sum(paid_share) == sum(owed_share) == cost` with zero floating-point drift.
3. **Shadow / invited user lifecycle:** Allowing expenses to be logged against an email address before the recipient signs up, then seamlessly claiming those balances on registration.

Size: M (a few weeks).
