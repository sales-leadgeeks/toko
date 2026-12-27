'use client';

import { Suspense, lazy } from 'react';

import { Skeleton } from '@/components/ui/skeleton';

/**
 * Lazy-loaded components with consistent loading states
 * These components are loaded on-demand to reduce initial bundle size
 */

export const LazySearchAutocomplete = lazy(() =>
  import('@/components/search-autocomplete').then((mod) => ({ default: mod.SearchAutocomplete })),
);

export const LazyLoyaltyDashboard = lazy(() =>
  import('@/entities/loyalty/ui/LoyaltyDashboard').then((mod) => ({
    default: mod.LoyaltyDashboard,
  })),
);

export const LazyPushPreferencesCard = lazy(() =>
  import('@/entities/web-push/ui/PushPreferencesCard').then((mod) => ({
    default: mod.PushPreferencesCard,
  })),
);

export const LazyPushNotificationBanner = lazy(() =>
  import('@/entities/web-push/ui/PushNotificationBanner').then((mod) => ({
    default: mod.PushNotificationBanner,
  })),
);

export const LazyNotificationBell = lazy(() =>
  import('@/components/notification-bell').then((mod) => ({ default: mod.NotificationBell })),
);

export const LazyCartDrawer = lazy(() =>
  import('@/components/cart-drawer').then((mod) => ({ default: mod.CartDrawer })),
);

/**
 * Generic skeleton loader for lazy components
 */
export function LazySkeleton({
  className = '',
  variant = 'default',
}: {
  className?: string;
  variant?: 'default' | 'card' | 'text' | 'hero' | 'grid';
}) {
  switch (variant) {
    case 'card':
      return (
        <div className={className}>
          <Skeleton className="aspect-square w-full rounded-xl" />
          <div className="mt-3 space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-[80%]" />
          </div>
        </div>
      );
    case 'text':
      return (
        <div className={className}>
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-3/4" />
        </div>
      );
    case 'hero':
      return (
        <div className={className}>
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="mt-4 h-4 w-2/3" />
          <Skeleton className="mt-4 h-12 w-48" />
        </div>
      );
    case 'grid':
      return (
        <div className={className}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex flex-col space-y-3">
                <Skeleton className="aspect-square w-full rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-[80%]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    default:
      return <Skeleton className={className} />;
  }
}

/**
 * Wrapper component for lazy loading with consistent fallback
 */
interface LazyWrapperProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  fallbackVariant?: 'default' | 'card' | 'text' | 'hero' | 'grid';
  className?: string;
}

export function LazyWrapper({
  children,
  fallback,
  fallbackVariant = 'default',
  className = '',
}: LazyWrapperProps) {
  return (
    <Suspense
      fallback={fallback || <LazySkeleton variant={fallbackVariant} className={className} />}
    >
      {children}
    </Suspense>
  );
}
