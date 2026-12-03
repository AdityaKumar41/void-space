'use client';
import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { listQueryUrl } from './list-query';

/** Next integrates the native history API with its router, including Back/Forward. */
export function useListQuery() {
  const params = useSearchParams();
  const update = useCallback((updates: Record<string, string | null>) => {
    window.history.replaceState(null, '', listQueryUrl(window.location.href, updates));
  }, []);
  return { params, update };
}
