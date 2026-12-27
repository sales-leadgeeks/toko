import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('account');

export default function AccountLayout({ children }: { children: ReactNode }) {
  return children;
}
