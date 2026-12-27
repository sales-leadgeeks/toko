import { usePathname } from 'next/navigation';

import { stripLocalePrefix } from './config';

/**
 * The path as the app's routes name it. On `/en/...` addresses the browser keeps the prefix that the
 * server removes, so comparing `usePathname()` with a route fails there.
 */
export function useAppPathname(): string {
  return stripLocalePrefix(usePathname() ?? '/');
}
