# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Groups of friends, roommates, travelers, and couples in India who split shared expenses in INR (₹ / paise) and need a clear, reliable record of who owes whom.

## Product Purpose
EvenTab is a minimal, dependable shared-expense splitter. Users create groups, invite members via expiring invite links, log single-payer expenses split equally, by exact amounts, or by percentage, view simplified per-group balances, record settlements to zero, and review an activity feed.

## Positioning
A restrained, zero-clutter group expense ledger built on integer paise math and real Postgres Row Level Security—no friend-outside-group sprawl, no fake demo data, and no half-working features.

## Operating Context
Used on mobile phones (360px) on the go and on desktop/laptop browsers (768px–1440px) in both light and dark mode.

## Capabilities and Constraints
- Auth: Email sign up, log in, log out via Supabase Auth.
- Groups & Invites: Create groups and join via random, expiring invite links (no email invites, no friends outside groups).
- Expenses: Add, edit, and delete single-payer expenses split by equal, exact amounts, or percentage (no shares or adjustment splits).
- Money & Math: Stored as integer paise, displayed in ₹; zero floats; deterministic remainder allocation; balances computed from expenses and settlements, never stored manually.
- Settlements: Full or partial recorded-only settlements (no real payment processing).
- Activity & Profile: Group activity feed and editable profile name.
- Security: Strict Supabase RLS on all tables (only group members can read/write); atomic multi-table writes via Postgres functions; non-recursive `security definer` membership checks with fixed `search_path`; service role key never reaches client.
- Removed from scope: Shares/adjustment splits, friends outside groups, separate "All expenses" page, demo reset, email invites.

## Brand Commitments
- Name: **EvenTab** (replaces SquareUp everywhere).
- Aesthetic: Restrained fintech look, one accent colour, clear type hierarchy, aligned tabular numbers, minimal motion, light and dark mode.

## Evidence on Hand
- Existing Next.js 15 + React 19 + Tailwind + Drizzle + Supabase Auth codebase (currently wired to `localStorage` mock data and `SquareUp` branding).
- Hosted Supabase project connected via Supabase MCP.

## Product Principles
1. Every visible button and screen must work end-to-end against real Supabase data.
2. Financial accuracy first: integer paise, atomic writes, and verifiable balances.
3. Restrained clarity: one net balance, per-group balances, and side-by-side desktop / stacked mobile layouts.
4. Strict group isolation: non-members can never read or mutate group data.
