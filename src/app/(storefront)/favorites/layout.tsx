import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('favorites');

export default function FavoritesLayout({ children }: { children: ReactNode }) {
  return children;
}
