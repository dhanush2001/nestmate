'use client';
import { useEffect } from 'react';
import { reportError } from '@/client/errors';

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { reportError(error, 'render'); }, [error]);
  return (
    <div className="nm-scroll">
      <h1 className="nm-h1">Something went wrong</h1>
      <p className="nm-sub">We’ve been notified. Please try again.</p>
      <button className="nm-btn nm-btn-primary" onClick={reset}>Try again</button>
    </div>
  );
}
