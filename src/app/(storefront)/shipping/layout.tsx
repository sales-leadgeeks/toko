import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('shipping');

export default function ShippingLayout({ children }: { children: ReactNode }) {
  return children;
}
