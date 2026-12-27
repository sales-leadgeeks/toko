import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('verifyEmail');

export default function VerifyEmailLayout({ children }: { children: ReactNode }) {
  return children;
}
