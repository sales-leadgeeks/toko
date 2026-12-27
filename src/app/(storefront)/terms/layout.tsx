import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('terms');

export default function TermsLayout({ children }: { children: ReactNode }) {
  return children;
}
