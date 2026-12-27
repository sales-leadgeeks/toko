import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('privacy');

export default function PrivacyLayout({ children }: { children: ReactNode }) {
  return children;
}
