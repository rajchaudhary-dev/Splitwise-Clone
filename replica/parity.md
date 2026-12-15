## Parity: 90.3 / 100

features 90.3  (29 counted, must-haves 16 of 18 done)

Not shippable yet: 2 must-have features are not done.

## By area, weakest first
- analytics                      0.0  (1 features)
- onboarding                    50.0  (2 features)
- notifications                 50.0  (1 features)
- expenses                      94.4  (14 features)
- friends                      100.0  (1 features)
- groups                       100.0  (3 features)
- balances                     100.0  (3 features)
- settlements                  100.0  (1 features)
- activity                     100.0  (1 features)
- settings                     100.0  (1 features)
- export                       100.0  (1 features)

## Missing, in build order
- [must] onboarding: Log in and password reset, partial  (Local demo login and reset UI built; real Supabase Auth wired in /replica-backend)
- [must] onboarding: Sign up with email or Google OAuth, partial  (Email signup and shadow-user invite claiming work locally; Google OAuth wired in /replica-backend)
- [should] expenses: Recurring expenses (weekly fortnightly monthly yearly), partial  (Repeat interval saved on expense; Vercel Cron generator wired in /replica-backend)
- [should] notifications: Email notification preferences for new/edited expenses, partial  (Preferences saved locally; Resend email dispatch wired in /replica-backend)
- [could] analytics: Spending summary charts by category, no  (Deferred optional analytics)
- [could] expenses: Saved default split percentages per group/friend, no  (Deferred optional convenience)

## Left out on purpose (not scored)
- Integrated payment rails (Venmo PayPal Splitwise Pay): Requires third-party payment partner deals and regional compliance
- Bank and credit card transaction import: US-only Plaid/aggregator integration outside core loop
- Automated OCR receipt scanning and itemization: Pro feature requiring third-party OCR/vision pipeline outside core loop
- Splitwise brand assets copy and existing user network: Cannot clone proprietary brand assets or existing user social graph

## Layout Diff

- `imgdiff.py` was not run because neither original screenshots (`replica/screens/`) nor headless browser screenshots (`replica/clone-screens/`) were captured in this Termux environment. Run `imgdiff.py` after capturing `1440x900` and `390x844` screenshots on a desktop/CI runner.

## Behaviour Diff

| Flow | Original does | Clone does | Action |
| --- | --- | --- | --- |
| F01 Sign up & create group | Email/Google signup + create group (6 clicks) | Email signup + invite claim works locally; Google OAuth & live Supabase Auth UI not yet wired to `/signup` & `/login` | Fix (wire Supabase Auth client to `S02`/`S03`) |
| F02 Add & split expense | 5 clicks, free tier capped at ~3–4 expenses/day | 5 clicks, all 5 split methods + multi-payer, **unlimited expenses** for all users | Keep (win over original) |
| F04 Settle up | 4 clicks; mixes manual recording with regional payment upsells | 4 clicks; clean manual settlement with 1-click preset from simplified transfers | Keep |
| F05 Simplify debts | Nested under Group Settings -> Advanced | 1-click toggle right on the Group Detail sidebar + Group Settings | Keep (fewer clicks) |
| F06 Edit/Delete/Restore | Soft delete with undo | Expandable row with Edit, Delete + 6s Undo toast, and live comments | Keep |
| F07 CSV export & search | Expense search gated behind Splitwise Pro | Full search + CSV export available to all users | Keep (win over original) |

## Verdict

**Not shippable yet** — feature score is **90.3 / 100**, and **0** S1/S2 bugs were found, but **2 must-have onboarding items** (`S02` Sign Up & `S03` Log In) are still wired to the local `localStorage` store rather than live Supabase Auth + Postgres.

## Top 5 Things to Build Next

1. Wire `src/app/signup/page.tsx` and `src/app/login/page.tsx` to Supabase Auth (`signUp`, `signInWithPassword`, `signInWithOAuth` for Google, and `POST /api/auth/claim-invites`).
2. Switch `src/lib/store.tsx` data mutations/reads from `localStorage` to our live `/api/groups`, `/api/expenses`, `/api/settlements`, and `/api/account` routes (and apply `replica/schema.sql` to Supabase).
3. Run Playwright + `@axe-core/playwright` (`e2e/flows.spec.ts`) and `imgdiff.py` on a desktop/CI environment to verify visual layout and accessibility.
4. Add `Spending summary charts by category` (`could`) on `/dashboard` or `/all`.
5. Add `Saved default split percentages` (`could`) per group/friend.

