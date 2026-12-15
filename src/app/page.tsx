import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck, Users } from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-text flex flex-col">
      <header className="h-16 border-b border-border px-4 sm:px-8 flex items-center justify-between max-w-content w-full mx-auto">
        <span className="text-xl font-bold tracking-tight text-text">SquareUp</span>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="text-sm font-semibold text-text hover:text-accent px-3 py-2 rounded-sm"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-accent text-accent-fg text-sm font-semibold hover:bg-accent-hover transition-colors"
          >
            Sign up
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-content w-full mx-auto px-4 sm:px-8 py-16 space-y-16">
        <section className="max-w-2xl space-y-6">
          <h1 className="text-display font-bold tracking-tight text-text">
            Shared bills, settled quietly.
          </h1>
          <p className="text-base text-text-muted leading-relaxed">
            Track shared household bills, trips, and dinners in one clear ledger. Split equally,
            by exact amounts, percentages, shares, or adjustments—with automatic debt simplification
            and zero daily caps.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 h-12 px-6 rounded-md bg-accent text-accent-fg text-base font-semibold hover:bg-accent-hover transition-colors"
            >
              <span>Open workspace</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center h-12 px-6 rounded-md bg-surface border border-border text-text text-base font-semibold hover:bg-surface-subtle transition-colors"
            >
              Create free account
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-md bg-surface border border-border space-y-2">
            <Users className="w-6 h-6 text-accent" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-text">1. Create a group</h2>
            <p className="text-sm text-text-muted">
              Organize roommates, trips, or couples and invite members by email—even before they sign up.
            </p>
          </div>
          <div className="p-6 rounded-md bg-surface border border-border space-y-2">
            <ShieldCheck className="w-6 h-6 text-accent" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-text">2. Log &amp; split bills</h2>
            <p className="text-sm text-text-muted">
              Supports single or multiple payers and five split modes with penny-exact minor-unit math.
            </p>
          </div>
          <div className="p-6 rounded-md bg-surface border border-border space-y-2">
            <CheckCircle2 className="w-6 h-6 text-success" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-text">3. Simplify &amp; settle</h2>
            <p className="text-sm text-text-muted">
              Collapse tangled IOUs into the fewest possible transfers and record payments in one click.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-6 px-4 sm:px-8 text-xs text-text-muted max-w-content w-full mx-auto flex justify-between">
        <span>SquareUp</span>
        <Link href="/design" className="hover:underline">
          Design primitives
        </Link>
      </footer>
    </div>
  );
}
