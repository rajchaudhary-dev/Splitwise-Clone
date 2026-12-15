'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useStore } from '@/lib/store';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 max-w-sm mx-auto">
      <div className="w-12 h-12 rounded-pill bg-surface-subtle text-text-muted flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-text mb-1">{title}</h3>
      <p className="text-sm text-text-muted mb-5">{description}</p>
      {action}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-[calc(100%-2rem)]"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.variant === 'error' ? 'alert' : 'status'}
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-text text-bg shadow-pop text-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {t.variant === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 text-success-surface" aria-hidden="true" />}
            {t.variant === 'error' && <AlertCircle className="w-4 h-4 shrink-0 text-danger-surface" aria-hidden="true" />}
            {t.variant === 'info' && <Info className="w-4 h-4 shrink-0 text-surface-subtle" aria-hidden="true" />}
            <span className="truncate">{t.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {t.onUndo && t.undoLabel && (
              <button
                type="button"
                onClick={() => {
                  t.onUndo?.();
                  dismissToast(t.id);
                }}
                className="text-xs font-semibold underline hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg rounded-sm px-1"
              >
                {t.undoLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-sm hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
