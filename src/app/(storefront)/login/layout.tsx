import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('login');

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
