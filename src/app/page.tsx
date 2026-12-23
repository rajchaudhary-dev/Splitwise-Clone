import Link from 'next/link';
import { ArrowRight, Check, Link2, Scale } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-text flex flex-col">
      <header className="h-16 border-b border-border px-4 sm:px-8 flex items-center justify-between max-w-content w-full mx-auto">
        <BrandMark href="/" />
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-sm text-sm font-semibold text-text-muted hover:text-text hover:bg-surface-subtle transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-sm bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover transition-all shadow-cap active:shadow-cap-press active:translate-y-[0.5px]"
          >
            Get started
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-content w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-20">
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 animate-rise">
            <h1 className="font-display font-light text-5xl sm:text-7xl tracking-tight text-text leading-[0.96]">
              Group expenses in ₹, settled to zero.
            </h1>
            <p className="text-base text-text-muted leading-relaxed max-w-lg">
              Share a group invite link, log single-payer bills by equal, exact rupee, or percentage
              splits, and see one simplified who-pays-whom ledger.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-sm bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover transition-all whitespace-nowrap shadow-cap active:shadow-cap-press active:translate-y-[0.5px]"
              >
                Create free account
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center h-11 px-5 rounded-[6px] bg-surface-subtle border border-border text-text text-sm font-semibold hover:bg-border/40 transition-colors whitespace-nowrap"
              >
                Log in
              </Link>
            </div>
          </div>

          {/* Dark Instrument Ledger Specimen */}
          <div className="lg:col-span-6 animate-rise-delay-1">
            <div
              aria-label="Sample group ledger"
              className="rounded-md border border-white/10 bg-[#1b1b1d] text-[#ededed] shadow-pop overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#222225]">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-[#0fb6ac] shadow-[0_0_8px_rgba(15,182,172,0.8)]"
                  />
                  <div>
                    <p className="text-base font-semibold text-white tracking-[-0.01em]">
                      Goa Trip
                    </p>
                    <p className="text-xs text-[#9a9a9e]">3 members · simplified</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#9a9a9e]">Your net</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-[#4fd8cf]">
                    +₹1,100.00
                  </p>
                </div>
              </div>

              <div className="divide-y divide-white/10">
                <div className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-[11px] text-[#9a9a9e] w-11 shrink-0">
                      18 Dec
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">Beach shack dinner</p>
                      <p className="text-xs text-[#9a9a9e]">Paid by you · split equally (₹800 each)</p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-white shrink-0">
                    ₹2,400.00
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-[11px] text-[#9a9a9e] w-11 shrink-0">
                      19 Dec
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">Airport cab</p>
                      <p className="text-xs text-[#9a9a9e]">Paid by Kabir · your share ₹500.00</p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-white shrink-0">
                    ₹900.00
                  </span>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#0fb6ac]/10 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="font-medium text-[#ededed]">Riya owes you</span>
                <span className="font-mono font-semibold tabular-nums text-[#4fd8cf]">
                  +₹1,100.00
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Architectural Ledger Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 border-t border-border pt-14 items-start animate-rise-delay-2">
          <div className="lg:col-span-5 rounded-sm border border-border bg-surface p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text">Exact integer paise math</h2>
              <span className="font-mono text-xs text-accent-ink">₹100.00 ÷ 3</span>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Every rupee is stored as integer paise—never floating point—so splits always sum to
              the exact bill total.
            </p>
            <div className="divide-y divide-border border border-border rounded-sm bg-bg text-xs">
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-text">Aarav</span>
                <span className="font-mono font-semibold tabular-nums text-text">₹33.34</span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-text">Kabir</span>
                <span className="font-mono font-semibold tabular-nums text-text">₹33.33</span>
              </div>
              <div className="px-3 py-2 flex items-center justify-between">
                <span className="text-text">Riya</span>
                <span className="font-mono font-semibold tabular-nums text-text">₹33.33</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="divide-y divide-border border-y border-border">
              <div className="py-5 flex items-start gap-4">
                <span className="w-9 h-9 rounded-sm bg-surface border border-border flex items-center justify-center shrink-0 text-accent-ink">
                  <Link2 className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-text">Expiring group invite links</h2>
                  <p className="text-sm text-text-muted mt-1">
                    Share a random invite link that expires automatically so friends join directly.
                  </p>
                </div>
              </div>

              <div className="py-5 flex items-start gap-4">
                <span className="w-9 h-9 rounded-sm bg-surface border border-border flex items-center justify-center shrink-0 text-accent-ink">
                  <Scale className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-text">Simplified who-pays-whom</h2>
                  <p className="text-sm text-text-muted mt-1">
                    Balances are computed live from expenses and settlements and collapsed into the
                    fewest transfers.
                  </p>
                </div>
              </div>

              <div className="py-5 flex items-start gap-4">
                <span className="w-9 h-9 rounded-sm bg-surface border border-border flex items-center justify-center shrink-0 text-accent-ink">
                  <Check className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-text">Full or partial settlements</h2>
                  <p className="text-sm text-text-muted mt-1">
                    Record UPI or cash repayments in one click and track every change in the activity
                    feed.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-text-muted">
              <span className="font-semibold text-text">Under the hood:</span>
              <span>Integer paise math (zero float drift)</span>
              <span>Postgres Row Level Security per group</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-6 px-4 sm:px-8 text-xs text-text-muted max-w-content w-full mx-auto flex items-center justify-between">
        <span className="font-display text-lg font-semibold text-text">EvenTab</span>
        <span>Group expense ledger in ₹</span>
      </footer>
    </div>
  );
}
