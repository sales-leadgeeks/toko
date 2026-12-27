import { useState } from 'react';

/**
 * Client-side paging for admin lists the API returns whole (customers, returns,
 * tickets, inventory). The page is clamped, so a shorter list never shows an
 * empty page; callers go back to page 1 when a filter changes.
 */
export function usePagedList<T>(items: readonly T[], pageSize: number) {
  const [requested, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requested, totalPages);
  return {
    page,
    setPage,
    totalPages,
    pageItems: items.slice((page - 1) * pageSize, page * pageSize),
  };
}
