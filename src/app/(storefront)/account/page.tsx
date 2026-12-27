'use client';

import {
  Award,
  Bell,
  BellRing,
  Clock,
  Heart,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  Shield,
  Smartphone,
  UserCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  LazyLoyaltyDashboard,
  LazyPushNotificationBanner,
  LazyWrapper,
} from '@/components/lazy-components';
import { useAuth } from '@/components/providers/AuthProvider';
import { RecentOrders } from '@/components/recent-orders';
import { SignInRequired } from '@/components/sign-in-required';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { hasApiCapability } from '@/shared/config/api-capabilities';
import { AccountDashboardSkeleton } from '@/shared/ui/skeletons/AccountDashboardSkeleton';
import { useToast } from '@/shared/ui/toast';

const MENU: Array<{
  key:
    | 'orders'
    | 'profile'
    | 'addresses'
    | 'favorites'
    | 'returns'
    | 'support'
    | 'alerts'
    | 'loyalty'
    | 'push'
    | 'notifications'
    | 'searches'
    | 'privacy';
  href: Route;
  icon: LucideIcon;
}> = [
  { key: 'orders', href: '/account/orders', icon: Package },
  { key: 'profile', href: '/account/profile', icon: UserCircle },
  { key: 'addresses', href: '/account/addresses', icon: MapPin },
  { key: 'favorites', href: '/favorites', icon: Heart },
  { key: 'returns', href: '/returns', icon: RotateCcw },
  { key: 'support', href: '/account/support', icon: MessageCircle },
  { key: 'alerts', href: '/account/alerts', icon: BellRing },
  { key: 'loyalty', href: '/account/loyalty', icon: Award },
  { key: 'notifications', href: '/account/notifications', icon: Bell },
  { key: 'push', href: '/account/push-settings', icon: Smartphone },
  { key: 'searches', href: '/account/searches', icon: Clock },
  { key: 'privacy', href: '/account/privacy', icon: Shield },
];

const MENU_ITEM_CLASS =
  'flex h-full min-h-[3.5rem] w-full items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export default function AccountPage() {
  const t = useTranslations('account.dashboard');
  const tCrumb = useTranslations('account.breadcrumb');
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const handleLogout = async () => {
    try {
      await logout();
      router.push('/');
    } catch (error) {
      toast({ variant: 'destructive', description: t('logoutFailed') });
    }
  };

  if (isLoading) {
    return <AccountDashboardSkeleton />;
  }

  if (!isAuthenticated || !user) {
    return <SignInRequired title={t('guestTitle')} description={t('guestDescription')} />;
  }

  return (
    <div className="space-y-8">
      <Breadcrumbs items={[{ label: tCrumb('home'), href: '/' }, { label: tCrumb('account') }]} />
      <div>
        <h1 className="break-words text-2xl font-bold">{t('welcome', { name: user.name })}</h1>
        <p className="text-sm text-muted-foreground">{user.email}</p>
        {user.emailVerified === false ? (
          <div className="mt-3 rounded-lg border border-warning-line bg-warning-soft p-3 text-sm text-warning">
            {t('unverified')}{' '}
            <Link href="/verify-email" className="font-medium text-warning underline">
              {t('verifyNow')}
            </Link>
          </div>
        ) : null}
      </div>

      <nav aria-label={t('menu')}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {MENU.filter(({ key }) => key !== 'loyalty' || hasApiCapability('loyaltyEarning')).map(
            ({ key, href, icon: Icon }) => (
              <li key={key}>
                <Link href={href} className={MENU_ITEM_CLASS}>
                  <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  {t(`links.${key}`)}
                </Link>
              </li>
            ),
          )}
          <li>
            <button type="button" onClick={handleLogout} className={MENU_ITEM_CLASS}>
              <LogOut className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              {t('links.logout')}
            </button>
          </li>
        </ul>
      </nav>

      <RecentOrders limit={5} />

      <LazyWrapper fallback={<></>}>
        <LazyPushNotificationBanner />
      </LazyWrapper>

      {hasApiCapability('loyaltyEarning') ? (
        <LazyWrapper>
          <LazyLoyaltyDashboard />
        </LazyWrapper>
      ) : null}
    </div>
  );
}
