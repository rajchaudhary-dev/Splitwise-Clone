# Entrepreneur Research & Fix Plan

Sample: **184 reviews** (150 with star ratings; 1 duplicate removed) across **2 sources**: Apple App Store (`id=458023433`, 150 reviews) and Hacker News Algolia API (34 comments). See [`replica/reviews.csv`](reviews.csv) and [`replica/feedback.md`](feedback.md).

## 1. What they hate (ranked)

1. **Price, paywalls & daily expense limits** — **43 reviews (23%), avg 2.1★, 2 sources.** Users despise daily caps (3–5 expenses/day) and forced 10-second countdown timers before adding a bill.
   - *"I understand the developer needs to make money but a 10-second timeout to add an expense without Splitwise Pro means the app is unusable and will get uninstalled permanently."* ([App Store, 1★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
   - *"Good app except now everything needs to be a paid upgrade: Splitwise is great HOWEVER - the limiting of how many transactions input unless you upgrade sucks!"* ([App Store, 3★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
2. **Spammy engagement & upsell notifications** — **11 reviews (6%), avg 1.9★, 2 sources.** Users who only open the app for trips or occasional dinners hate marketing/engagement pushes.
   - *"Too many spammy engagement notifications: Useful once or twice a year when a group trip needs to coordinate expenses."* ([App Store, 1★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
   - *"And No I do not need a new debit card."* ([App Store, 2★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
3. **Billing, auto-renew traps & hard cancellation** — **8 reviews (4%), avg 1.0★, 2 sources.**
   - *"Scam: Will auto charge your card for a full year if you try the pro trial"* ([App Store, 1★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
4. **Confusing / clunky flows (especially offline vs. online settle-up)** — **9 reviews (5%), avg 1.8★, 2 sources.**
   - *"Confusing: It’s not terribly intuitive and it just let me make a payment when I was simply trying to show I had paid offline."* ([App Store, 3★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
5. **Slow, laggy, bloated & ad-heavy experience** — **13 reviews combined (bugs 8, slow 5), 2 sources** (+ **8** Ads reviews, thin: 1 source).
   - *"Now I am considering switching because it has too many ads and the daily number of expenses I can put add is 5"* ([App Store, 1★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))

## 2. What is missing

1. **Zero-limit, zero-timer core ledger (search, multi-currency, CSV export free for all)** — requested across **43** pricing/paywall complaints.
2. **Itemized / editable breakdown view after adding a bill** — *"For receipt scanning option in non-pro version, after adding the bill please all the option to view and edit or atleast view the itemized summary."* ([App Store, 4★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
3. **Silent-by-default / zero-marketing mode** — *"It does what it needs to do but needs to leave me alone otherwise and stop sending notifications when I have no use for it."* ([App Store, 2★](https://itunes.apple.com/us/review?id=458023433&type=Purple%20Software))
4. **Offline-friendly / occasional-trip friendliness** (thin: 3 reviews, 2 sources) — *"Useful once or twice a year when a group trip needs to coordinate expenses."*

## 3. What is unsolved

- **Occasional trip & casual friend groups ("twice-a-year splitters"):** People who split bills on 2–3 trips a year refuse a $5/month subscription, hate 10-second cooldowns, and uninstall when bombarded with engagement spam or debit-card promos.
- **Privacy-conscious, ad-free households:** Roommates who want a fast, predictable, ad-free ledger with unambiguous "Record cash/external payment" vs. money-transfer UI.

## 4. The fix plan

| # | Fix | Size | Skill | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | **Unlimited expenses, search, multi-currency & CSV export with zero daily caps or countdown timers** | S | `/replica-build` | **Already built** (no Stripe/paywall) | 43 reviews (23%) on Price & paywalls |
| 2 | **Zero ads, zero debit-card/promo upsells, zero spam notifications** | S | `/replica-build` | **Already built** (no Resend/ads) | 11 notification + 8 ad reviews |
| 3 | **Unambiguous "Record external payment" flow (clear cash/bank-transfer label, never confused with live bank charge)** | S | `/replica-build` | **Already built** (`S09`) | Confusing/clunky UX (9 reviews) |
| 4 | **Read-only shareable group summary link (view balances & expenses without forcing an account for casual trip members)** | M | `/replica-build` | **To build** | Occasional trip splitters (3+ reviews) |
| 5 | **Keyboard-first "Quick Add" bar on Dashboard & Group Detail (add an equal-split bill in 10 seconds without opening a full modal)** | S | `/replica-build` | **To build** | Slow/clunky UX (14 reviews combined) |

## 5. Positioning angle

1. **Option A (Recommended):**
   For **friend groups, roommates, and travelers** who **hate daily expense caps, 10-second countdown timers, and subscription upsells**, **EvenSplit** **gives you unlimited expenses, debt simplification, search, and CSV export with zero ads and zero nags**.
   *Evidence: Price & paywalls (43 reviews, 2 sources) + Notifications & spam (11 reviews, 2 sources).*

2. **Option B:**
   For **occasional trip organizers** who **only split bills a few times a year and refuse another monthly subscription**, **EvenSplit** **lets everyone see balances and settle up cleanly without paywalls or engagement spam**.
   *Evidence: Occasional-trip complaints inside Price & paywalls + Notifications.*

3. **Option C:**
   For **practical households** who **are tired of bloated, slow finance apps pushing debit cards and ads**, **EvenSplit** **is a fast, quiet, penny-exact shared ledger that stays out of your way**.
   *Evidence: Slow/clunky (14 reviews) + Ads (8 reviews).*
