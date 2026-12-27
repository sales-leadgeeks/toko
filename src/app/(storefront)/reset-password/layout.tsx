import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('resetPassword');

export default function ResetPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
