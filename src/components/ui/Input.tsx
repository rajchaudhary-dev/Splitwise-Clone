'use client';

import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  prefixText?: string;
}

export function Input({
  label,
  error,
  hint,
  prefixText,
  id,
  className = '',
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-text">
        {label}
      </label>
      <div className="relative flex items-center">
        {prefixText && (
          <span
            className="absolute left-3 text-sm font-mono text-text-muted select-none pointer-events-none"
            aria-hidden="true"
          >
            {prefixText}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full h-10 bg-bg text-text text-sm rounded-sm border transition-colors duration-fast placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:bg-surface disabled:cursor-not-allowed ${
            error ? 'border-danger' : 'border-border-input'
          } ${prefixText ? 'pl-11 pr-3 font-mono tabular-nums' : 'px-3'} ${className}`}
          {...rest}
        />
      </div>
      {error ? (
        <p id={errorId} className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
