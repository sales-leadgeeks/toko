import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('flashSales');

export default function FlashSalesLayout({ children }: { children: ReactNode }) {
  return children;
}
