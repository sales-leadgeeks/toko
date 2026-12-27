'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { useAuth } from '@/components/providers/AuthProvider';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

const UserHome = dynamic(() => import('@/components/user-home').then((mod) => mod.UserHome), {
  loading: () => <HomeSkeleton />,
});

interface HomeContentProps {
  /** The landing page, rendered on the server. */
  landing: ReactNode;
  /** This browser signed in before (`SIGNED_IN_COOKIE`), so the personal home is likely. */
  expectUser: boolean;
}

/**
 * The landing page for guests, the personal home for signed-in customers. The session is only known
 * in the browser: until it is checked, show what this visitor will most likely get.
 */
export function HomeContent({ landing, expectUser }: HomeContentProps) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isAuthenticated) return <UserHome />;
  return isLoading && expectUser ? <HomeSkeleton /> : landing;
}

function HomeSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true">
      <div className="grid gap-4 lg:grid-cols-3">
        <BaseSkeleton className="h-56 w-full rounded-[2rem] lg:col-span-2" />
        <BaseSkeleton className="h-56 w-full rounded-2xl" />
      </div>
      <BaseSkeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}
