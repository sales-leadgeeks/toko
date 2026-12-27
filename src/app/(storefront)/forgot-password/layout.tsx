import type { ReactNode } from 'react';

import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('forgotPassword');

export default function ForgotPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
