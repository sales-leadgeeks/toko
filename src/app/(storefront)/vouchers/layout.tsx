import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('vouchers');

export default function VouchersLayout({ children }: { children: ReactNode }) {
  return children;
}
