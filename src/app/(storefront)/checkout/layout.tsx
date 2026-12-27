import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('checkout');

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return children;
}
