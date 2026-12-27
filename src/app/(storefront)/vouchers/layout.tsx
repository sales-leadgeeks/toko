import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { staticPageMetadata } from '@/shared/seo/static-page';

export function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('vouchers', '/vouchers');
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
