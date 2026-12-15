# Test plan: EvenSplit

Build: local  Date: 2026-12-15  Env: local, seed data

| case | flow | type | steps | expected | auto | result |
| --- | --- | --- | --- | --- | --- | --- |
| F01-H1 | sign up & create group | happy | open `/signup`, enter name/email/password, submit, create group with 1 invitee | redirected to `/groups/[id]`, group visible in sidebar | e2e | pending (browser) |
| F01-E1 | sign up claims shadow invite | edge: invited email | sign up using `taylor@example.com` (invited in seed) | account created and existing group membership claimed | e2e | pending (browser) |
| F01-E2 | create group with empty name | edge: empty input | open Create Group modal, submit blank name | validation error shown, no group created | e2e | pending (browser) |
| F01-N1 | sign up with existing active email | negative: duplicate | submit `alex@example.com` on `/signup` | error shown: account already exists | e2e | pending (browser) |
| F02-H1 | add & split expense equally | happy | open group, click Add an expense, enter $30.00, save | expense row appears, member balances update by +/-$10.00 | unit + e2e | PASS (unit) |
| F02-E1 | penny-exact 3-way split ($10.00 / 3) | edge: rounding | split `1000` cents equally across 3 users | shares sum to exactly `1000` cents (`334, 333, 333`) | unit | PASS |
| F02-E2 | exact/percent/shares/adjustment splits | edge: all split modes | compute splits for exact, %, shares, +/- adjustment | `sum(owedCents) === costCents` for every mode | unit | PASS |
| F02-E3 | multi-payer expense | edge: 2 payers | 2 payers pay $60 + $40 on $100 bill | `sum(paidCents) === 10000` and net balances accurate | unit | PASS |
| F02-N1 | mismatched exact/percent sum | negative: bad split | enter percentages summing to 90% | validation error returned, no expense saved | unit | PASS |
| F03-H1 | add non-group friend expense | happy | open `/friends/u-jordan`, click Add an expense, save | friend net balance updates immediately | e2e | pending (browser) |
| F04-H1 | settle up manual payment | happy | open group, click Settle, confirm preset amount, save | settlement row added, suggested transfer cleared | unit + e2e | PASS (unit) |
| F04-N1 | settle up zero or same-person | negative: invalid | submit `0.00` or same payer & recipient | validation error shown, no settlement created | unit + e2e | PASS (HTTP 422) |
| F05-H1 | toggle Simplify Debts | happy | run `simplifyDebts` on 3-person chain A->B->C | collapses 2 edges into 1 transfer preserving net balances | unit | PASS |
| F06-H1 | edit, comment, delete & restore | happy | expand expense row, post comment, delete, click Undo | comment saved, delete hides row, Undo restores it | e2e | pending (browser) |
| F07-H1 | activity, search & CSV export | happy | open `/activity`, `/all`, search `"Cabin"`, export CSV, save `/account/settings` | filtered rows match, CSV downloads, settings persist | http + e2e | PASS (HTTP 200) |
| SEC-N1 | unauthenticated API access | negative: no session | `GET /api/groups`, `POST /api/expenses`, `GET /api/account` without auth | returns `401` or `503` (never `500` or data leak) | http | PASS |
| A11Y-1 | mobile (390px) & desktop (1440px) + axe | edge: responsive & a11y | render `/`, `/dashboard`, `/groups/g-apt`, `/all`, `/account/settings` | 0 console errors, 0 5xx responses, 0 axe violations | e2e | pending (browser) |
