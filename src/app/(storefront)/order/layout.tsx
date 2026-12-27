import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('order');

export default function OrderLayout({ children }: { children: ReactNode }) {
  return children;
}
