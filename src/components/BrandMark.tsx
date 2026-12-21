import React from 'react';
import Link from 'next/link';

export function BrandMark({ href = '/' }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 text-text hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-[6px]"
    >
      <span className="w-6 h-6 rounded-[6px] bg-accent text-accent-fg inline-flex items-center justify-center shrink-0">
        <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5" aria-hidden="true">
          <path
            d="M3 5.5h10M3 10.5h6.5M11.5 10.5H13"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="text-[18px] font-semibold tracking-normal leading-none">EvenTab</span>
    </Link>
  );
}
