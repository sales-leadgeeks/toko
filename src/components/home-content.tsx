'use client';

import { LandingPage } from '@/components/landing-page';
import { useAuth } from '@/components/providers/AuthProvider';
import { UserHome } from '@/components/user-home';

/** The landing page for guests, the personal home for signed-in customers. */
export function HomeContent() {
  const { isAuthenticated, isLoading } = useAuth();

  // Show loading skeleton while checking auth
  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return isAuthenticated ? <UserHome /> : <LandingPage />;
}
