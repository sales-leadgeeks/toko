import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('register');

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
