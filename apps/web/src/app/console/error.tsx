'use client';
import * as React from 'react';
import Link from 'next/link';
import { Button, buttonVariants } from '../../components/ui/button';

/** Recover in place without exposing internal exceptions in the learning interface. */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="dashboard-error" role="alert" aria-labelledby="dashboard-error-title">
      <h1 id="dashboard-error-title">This page couldn’t load</h1>
      <p>
        Try opening it again. If the problem continues, return to your lessons and try another page.
      </p>
      <div className="learning-inline-actions">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        <Link className={buttonVariants({ variant: 'outline' })} href="/console/learn">
          Back to my lessons
        </Link>
      </div>
      <p className="text-sm text-ink-dim">Support reference: {error.digest ?? 'UI.RENDER'}</p>
    </section>
  );
}
