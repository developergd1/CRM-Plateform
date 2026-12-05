'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Reads and updates URL query parameters without full-page reloads.
 * Preserves existing query parameters and avoids creating redundant history entries.
 */
export function useUrlQuerySync() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const getParam = useCallback(
    (key: string, fallback = ''): string => {
      return searchParams?.get(key) ?? fallback;
    },
    [searchParams]
  );

  const setParams = useCallback(
    (updates: Record<string, string | null | undefined>, method: 'replace' | 'push' = 'replace') => {
      if (!pathname) return;
      const params = new URLSearchParams(searchParams?.toString() || '');
      let changed = false;

      for (const [k, v] of Object.entries(updates)) {
        const current = params.get(k);
        if (v === null || v === undefined || v === '' || v === 'ALL') {
          if (current !== null) {
            params.delete(k);
            changed = true;
          }
        } else if (current !== v) {
          params.set(k, v);
          changed = true;
        }
      }

      if (!changed) return;
      const qs = params.toString();
      const target = qs ? `${pathname}?${qs}` : pathname;
      if (method === 'push') {
        router.push(target, { scroll: false });
      } else {
        router.replace(target, { scroll: false });
      }
    },
    [pathname, router, searchParams]
  );

  return { getParam, setParams };
}
