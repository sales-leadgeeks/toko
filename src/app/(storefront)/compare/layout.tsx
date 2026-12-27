import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('compare');

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
