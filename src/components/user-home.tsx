'use client';

import { ArrowRight, BadgeCheck, Heart, Package, ShoppingCart } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { CategoriesSection } from '@/components/categories-section';
import { FlashSaleSection } from '@/components/landing/flash-sale-section';
import { PersonalizedRecommendations } from '@/components/personalized-recommendations';
import { ProductShelf } from '@/components/product-shelf';
import { useAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCartQuery } from '@/entities/cart/hooks';
import { useFavoritesQuery } from '@/entities/favorites/hooks';
import { useOrders } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import { humanizeStatus, orderStatusLabel } from '@/shared/i18n/status';
import { useFormat } from '@/shared/i18n/use-format';
import { useCartStore } from '@/stores/cart-store';

/** The most products one list request returns; the API cannot filter by discount yet. */
const CATALOG_PAGE_LIMIT = 100;

export function UserHome() {
  const t = useTranslations('common.landing.userHome');
  const { user } = useAuth();
  const displayName = user?.name || user?.email?.split('@')[0] || t('fallbackName');

  const cartId = useCartStore((state) => state.cartId);
  const { data: cart } = useCartQuery(cartId ?? undefined);
  const { data: favorites } = useFavoritesQuery();

  return (
    <div className="space-y-10 sm:space-y-14">
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col justify-between gap-6 rounded-[2rem] border border-border/80 bg-card p-6 shadow-[0_18px_45px_-36px_rgba(43,32,22,0.5)] sm:p-8 lg:col-span-2">
          <div className="space-y-3">
            {user?.emailVerified ? (
              <p className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
                <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                {t('verified')}
              </p>
            ) : null}
            <h1 className="font-display break-words text-4xl leading-none text-foreground sm:text-5xl">
              {t('welcome', { name: displayName })}
            </h1>
            <p className="text-sm text-muted-foreground">{t('description')}</p>
          </div>
          <LatestOrder />
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <SummaryLink
            href="/favorites"
            icon={Heart}
            label={t('favorites')}
            value={favorites ? t('favoritesCount', { count: favorites.length }) : t('open')}
          />
          <SummaryLink
            href="/cart"
            icon={ShoppingCart}
            label={t('cart')}
            value={cart ? t('cartCount', { count: cart.itemCount }) : t('open')}
          />
          <SummaryLink
            href="/account/orders"
            icon={Package}
            label={t('history')}
            value={t('allOrders')}
            className="col-span-2 lg:col-span-1"
          />
        </div>
      </section>

      <FlashSaleSection />

      <section className="space-y-5" aria-labelledby="home-products">
        <h2 id="home-products" className="text-2xl font-bold tracking-tight">
          {t('catalogTitle')}
        </h2>
        <Tabs defaultValue="recommended" className="space-y-5">
          <TabsList>
            <TabsTrigger value="recommended">{t('tabs.recommended')}</TabsTrigger>
            <TabsTrigger value="popular">{t('tabs.popular')}</TabsTrigger>
            <TabsTrigger value="deals">{t('tabs.deals')}</TabsTrigger>
          </TabsList>
          <TabsContent value="recommended">
            <PersonalizedRecommendations limit={8} hideTitle />
          </TabsContent>
          <TabsContent value="popular">
            <ProductShelf
              title={t('tabs.popular')}
              filters={{ sort: 'popularity:desc', limit: 8 }}
              href={'/products?sort=popularity' as Route}
              hideTitle
            />
          </TabsContent>
          <TabsContent value="deals">
            <ProductShelf
              title={t('tabs.deals')}
              filters={{ limit: CATALOG_PAGE_LIMIT }}
              select={(product) => (product.originalPrice ?? 0) > product.price}
              emptyText={t('dealsEmpty')}
              hideTitle
            />
          </TabsContent>
        </Tabs>
      </section>

      <CategoriesSection />
    </div>
  );
}

/** The newest order with its real status. Nothing is shown to someone who has not ordered yet. */
function LatestOrder() {
  const t = useTranslations('common.landing.userHome');
  const tAccount = useTranslations('account');
  const fmt = useFormat();
  const { data } = useOrders(1, 1);
  const order = data?.data?.[0];

  if (!order) return null;

  const status = orderStatusLabel(tAccount, order.status) ?? humanizeStatus(order.status);
  const isUnpaid = order.status.toLowerCase() === 'pending_payment';

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-muted-foreground">{t('lastOrder')}</p>
        <p className="font-semibold text-foreground">
          {orderReference(order)} · {status}
        </p>
        <p className="text-muted-foreground">
          {fmt.date(order.createdAt)} · {fmt.currency(order.total)}
        </p>
      </div>
      <Button asChild size="sm" variant={isUnpaid ? 'default' : 'outline'} className="shrink-0">
        <Link
          href={
            (isUnpaid ? `/order/confirmation/${order.id}` : `/account/orders/${order.id}`) as Route
          }
        >
          {isUnpaid ? t('payOrder') : t('viewOrder')}
        </Link>
      </Button>
    </div>
  );
}

function SummaryLink({
  href,
  icon: Icon,
  label,
  value,
  className = '',
}: {
  href: Route;
  icon: LucideIcon;
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent/50 ${className}`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span className="block text-sm font-bold text-foreground sm:text-base">{value}</span>
      </span>
      <ArrowRight
        className="hidden h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transition-none sm:block"
        aria-hidden="true"
      />
    </Link>
  );
}
