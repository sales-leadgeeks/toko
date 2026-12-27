import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('returns');

export default function ReturnsLayout({ children }: { children: ReactNode }) {
  return children;
}
