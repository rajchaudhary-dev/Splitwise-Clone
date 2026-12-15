# Component Specs

All UI icons use **Lucide** (`lucide-react`, MIT). All components consume semantic Tailwind tokens from `tokens.css` / `tailwind.config.ts` — never raw hex values.

## Button
```
Button
  variants  primary, secondary, ghost, danger
  sizes     sm 32px, md 40px, lg 48px
  states    default, hover, active, focus-visible (2px ring, accent), disabled, loading
  tokens    primary: bg accent, text accent-fg, hover bg accent-hover; secondary: bg surface, border border, text text; ghost: bg transparent, hover bg surface; danger: bg danger, text accent-fg; radius md, font sm/600
  a11y      real <button>, visible focus ring, aria-busy="true" when loading while keeping label text for screen readers
  used on   all (S01–S13)
```

## Input / AmountInput
```
Input / AmountInput
  variants  text, email, password, currency-numeric (tabular-nums, right-aligned amount with currency prefix)
  sizes     md 40px, lg 48px
  states    default, hover, focus-visible (2px ring, accent), error (border danger + inline error message), disabled
  tokens    bg bg, border border-input, text text, placeholder text-muted, radius sm, font sm (or lg/mono for AmountInput)
  a11y      associated <label>, aria-invalid="true" + aria-describedby pointing to error text on error
  used on   S02, S03, S06, S08, S09, S12, S13
```

## Modal / Drawer
```
Modal / Drawer
  variants  centered modal (desktop >= 768px), bottom sheet / full-screen drawer (mobile < 768px)
  sizes     sm 420px, md 560px
  states    closed, opening, open, submitting (prevents backdrop dismiss while saving)
  tokens    bg bg, border border, shadow pop, radius lg, backdrop rgba(16,24,40,.45)
  a11y      Radix Dialog primitive; focus trap, Esc closes (unless submitting), aria-labelledby title, restores focus on close
  used on   S06, S08, S09
```

## SidebarNav
```
SidebarNav
  variants  desktop fixed left sidebar (240px), mobile slide-over drawer
  sizes     width 240px, item height 36px
  states    default, hover, active-route (bg surface-subtle, text accent, font 600), collapsed (mobile)
  tokens    bg surface, border-r border, text text, muted text-muted, radius sm
  a11y      <nav aria-label="Main navigation">, aria-current="page" on active link, mobile toggle button with aria-expanded
  used on   S04, S05, S07, S11, S12, S13
```

## BalanceSummaryCard
```
BalanceSummaryCard
  variants  3-column summary (total balance, you owe, you are owed)
  sizes     full width of center column, min-height 88px
  states    positive (success), negative (danger), settled (text-muted), loading (skeleton)
  tokens    bg surface, border border, radius md, shadow card, numbers font mono/lg/700
  a11y      semantic <dl> pairs; screen-reader text clarifies "+$25.00" as "You are owed $25.00"
  used on   S04, S05, S07
```

## BalanceListItem
```
BalanceListItem
  variants  owes-you, you-owe, settled, pending-invite
  sizes     min-height 56px
  states    default, hover (bg surface), focus-visible, expanded
  tokens    bg bg, border-b border, positive text success, negative text danger, muted text-muted
  a11y      interactive row is a <Link> or <button> with full accessible label ("Alex owes you $24.50")
  used on   S04, S05, S07
```

## ExpenseRow
```
ExpenseRow
  variants  standard expense, settlement payment (is_payment=true), deleted (line-through + muted)
  sizes     min-height 64px
  states    collapsed, expanded (shows S10 breakdown/comments), hover, loading
  tokens    bg bg, hover bg surface, date badge bg surface-subtle, cost font mono/sm/600
  a11y      expand toggle uses <button aria-expanded>, deleted badge announced clearly
  used on   S05, S07, S12
```

## SplitMethodTabs
```
SplitMethodTabs
  variants  equally, exact, percentage, shares, adjustment
  sizes     tab height 36px
  states    active (bg bg, shadow card, text text), inactive (text text-muted), error-badge (sum mismatch)
  tokens    container bg surface, radius sm, padding 4px
  a11y      role="tablist" / role="tab" with arrow-key navigation and aria-selected
  used on   S08
```

## ParticipantPicker
```
ParticipantPicker
  variants  group/friend autocomplete with removable chips + inline "Invite by email" option
  sizes     min-height 44px
  states    empty, searching, selected, invite-new-email, error
  tokens    chip bg surface-subtle, text text, radius pill
  a11y      role="combobox", aria-expanded, keyboard Backspace removes last chip, Esc closes dropdown
  used on   S06, S08
```

## CategoryPicker
```
CategoryPicker
  variants  popover icon + label grid (General, Food & Drink, Groceries, Home, Utilities, Transport, Entertainment)
  sizes     trigger 40px, grid item 64x56px
  states    closed, open, selected (border accent, bg surface)
  tokens    bg bg, border border, shadow pop, radius md
  a11y      popover button with aria-haspopup="listbox", arrow-key grid navigation
  used on   S08
```

## CurrencySelect
```
CurrencySelect
  variants  ISO 4217 code + symbol dropdown
  sizes     md 40px
  states    default, open, disabled
  tokens    bg bg, border border-input, radius sm, font sm
  a11y      native <select> or Radix Select with searchable typeahead and aria-label="Currency"
  used on   S02, S08, S09, S13
```

## DatePicker
```
DatePicker
  variants  calendar popover (defaults to today; normalizes to calendar date)
  sizes     trigger 40px
  states    default, open, selected, disabled
  tokens    bg bg, border border-input, selected day bg accent text accent-fg, radius md
  a11y      keyboard arrow-key day navigation, Esc closes popover, announces selected date
  used on   S08, S09
```

## Toast / UndoBanner
```
Toast / UndoBanner
  variants  success, error, info-with-undo (e.g., after deleting an expense)
  sizes     max-width 420px
  states    visible, auto-dismissing (6s; paused on hover/focus)
  tokens    bg text, text bg (inverted high-contrast) or semantic surface + border, shadow pop, radius md
  a11y      role="status" aria-live="polite" (aria-live="assertive" for error); Undo button keyboard-focusable
  used on   S04, S05, S07, S10, S13
```

## EmptyState
```
EmptyState
  variants  no-balances, empty-group, no-activity, no-search-results
  sizes     centered block max-width 360px, padding 48px 16px
  states    default
  tokens    icon circle bg surface-subtle text text-muted, title font lg, body font sm text-muted
  a11y      semantic heading + clear primary CTA button
  used on   S04, S05, S07, S11, S12
```
