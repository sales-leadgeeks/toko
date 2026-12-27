import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('health');

export default function HealthLayout({ children }: { children: ReactNode }) {
  return children;
}
