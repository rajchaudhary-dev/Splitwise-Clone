# Build Log

| ID | date | status | missing | notes |
| --- | --- | --- | --- | --- |
| S01 | 2026-12-15 | done | — | Clean-room landing page with direct links to demo workspace and signup |
| S02 | 2026-12-15 | done | — | Wired to Supabase Auth (email + Google OAuth + `/api/auth/claim-invites`) with demo fallback |
| S03 | 2026-12-15 | done | — | Wired to Supabase Auth (`signInWithPassword`, `resetPasswordForEmail`, Google OAuth) + demo fallback |
| S04 | 2026-12-15 | done | — | Dashboard with 3-column BalanceSummaryCard, You Owe / You Are Owed lists, loading & empty states |
| S05 | 2026-12-15 | done | — | Group Detail with expense ledger, Simplify Debts toggle, suggested transfers, member balances |
| S06 | 2026-12-15 | done | — | Create Group modal (`GroupModal`) + Group Settings modal on `S05` with add/remove member & delete/undo |
| S07 | 2026-12-15 | done | — | Friend Detail with net balance, per-group breakdown, shared expenses, invite-pending badge |
| S08 | 2026-12-15 | done | — | Add/Edit Expense modal (`ExpenseModal`) with all 5 split methods, multi-payer, categories, repeat, notes |
| S09 | 2026-12-15 | done | — | Settle Up modal (`SettleUpModal`) with payer/recipient swap, preset balance, full/partial payment |
| S10 | 2026-12-15 | done | — | Expandable `ExpenseRow` with share breakdown, edit, delete + Undo toast, and live comment thread |
| S11 | 2026-12-15 | done | — | Recent Activity feed with All / Expenses / Payments filter |
| S12 | 2026-12-15 | done | — | All Expenses view with real-time search and CSV export |
| S13 | 2026-12-15 | done | — | Account & Notification Settings (profile, default currency, email notification toggles) |

Note on screenshots: Browser screenshot capture (`replica/clone-screens/`) was skipped in this headless Termux environment; all routes were verified via TypeScript (`tsc --noEmit`) and production Next.js build (`next build`).
