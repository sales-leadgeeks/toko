'use client';

import { Copy } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { CustomerGuard } from '@/components/customer-guard';
import { Button } from '@/components/ui/button';
import { useOrderQuery, useShipment } from '@/entities/orders/api/hooks';
import { orderReference } from '@/entities/orders/reference';
import { orderSupportHref } from '@/entities/orders/support-link';
import { OrderStatusBadge } from '@/entities/orders/ui/OrderStatusBadge';
import { ApiClientError } from '@/lib/api/apiClient';
import type { Shipment } from '@/lib/api/types';
import { humanizeStatus, shipmentStatusLabel } from '@/shared/i18n/status';
import { useFormat } from '@/shared/i18n/use-format';
import { EmptyState } from '@/shared/ui/EmptyState';
import { OrderTrackingSkeleton } from '@/shared/ui/skeletons/OrderTrackingSkeleton';
import { useToast } from '@/shared/ui/toast';

function TrackingMapLoading() {
  const t = useTranslations('account.tracking');
  return (
    <div className="mt-4 flex h-48 items-center justify-center rounded-lg border border-dashed bg-muted/30 text-sm text-muted-foreground">
      {t('mapLoading')}
    </div>
  );
}

const TrackingMap = dynamic(() => import('@/components/tracking-map'), {
  ssr: false,
  loading: () => <TrackingMapLoading />,
});

export default function OrderTrackingPage() {
  return (
    <CustomerGuard>
      <OrderTracking />
    </CustomerGuard>
  );
}

function OrderTracking() {
  const t = useTranslations('account.tracking');
  const params = useParams();
  const orderId = typeof params?.orderId === 'string' ? params.orderId : '';
  const orderQuery = useOrderQuery(orderId);
  const order = orderQuery.data;
  // The order carries a `shipping` block once it has a parcel; without one the endpoint is a 404.
  const shipmentQuery = useShipment(order?.shipping ? orderId : '');

  if (orderQuery.isLoading || shipmentQuery.isLoading) {
    return <OrderTrackingSkeleton />;
  }

  const isMissing =
    orderQuery.error instanceof ApiClientError &&
    (orderQuery.error.status === 404 || orderQuery.error.status === 400);
  if (!orderId || isMissing) {
    return (
      <EmptyState
        title={t('notFoundTitle')}
        description={t('notFoundDescription')}
        cta={{ label: t('viewAllOrders'), href: '/account/orders' }}
        headingLevel={1}
      />
    );
  }

  if (!order || (shipmentQuery.isError && !shipmentQuery.data)) {
    return (
      <div role="alert" className="space-y-4 py-16 text-center">
        <h1 className="text-2xl font-bold">{t('loadFailedTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('loadFailedDescription')}</p>
        <Button
          onClick={() => {
            void orderQuery.refetch();
            void shipmentQuery.refetch();
          }}
        >
          {t('retry')}
        </Button>
      </div>
    );
  }

  const reference = orderReference(order);
  const shipment = shipmentQuery.data ?? null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-muted-foreground">{t('orderNumber', { number: reference })}</p>
          <OrderStatusBadge status={order.status} />
        </div>
      </header>

      {shipment ? (
        <ShipmentDetails shipment={shipment} />
      ) : (
        <div className="space-y-4 rounded-2xl border bg-card p-6">
          <p>{t(`noShipment.${noShipmentReason(order.status)}`)}</p>
          {noShipmentReason(order.status) === 'onTheWay' ? (
            <Button asChild variant="outline" size="sm">
              <Link href={orderSupportHref(order.id, t('supportSubject', { number: reference }))}>
                {t('askSupport')}
              </Link>
            </Button>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href={`/account/orders/${order.id}`}>{t('backToOrder')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/account/orders">{t('viewAllOrders')}</Link>
        </Button>
      </div>
    </div>
  );
}

function noShipmentReason(status: string): 'waiting' | 'onTheWay' | 'stopped' {
  switch (status.toLowerCase()) {
    case 'shipped':
    case 'out_for_delivery':
    case 'delivered':
      return 'onTheWay';
    case 'cancelled':
    case 'expired':
      return 'stopped';
    default:
      return 'waiting';
  }
}

function ShipmentDetails({ shipment }: { shipment: Shipment }) {
  const t = useTranslations('account.tracking');
  const tAccount = useTranslations('account');
  const fmt = useFormat();
  const { toast } = useToast();
  const label = (status: string) =>
    shipmentStatusLabel(tAccount, status) ?? humanizeStatus(status.toLowerCase());
  const { trackingNumber } = shipment;
  // Newest first; updates without a time go last.
  const events = useMemo(() => {
    const time = (occurredAt: string | null) => Date.parse(occurredAt ?? '') || 0;
    return [...shipment.events].sort((a, b) => time(b.occurredAt) - time(a.occurredAt));
  }, [shipment.events]);
  const hasLocations = events.some((event) => event.location);

  const copyTrackingNumber = async () => {
    try {
      await navigator.clipboard.writeText(trackingNumber ?? '');
      toast({ variant: 'success', title: t('copied') });
    } catch {
      toast({ variant: 'destructive', title: t('copyFailed') });
    }
  };

  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5">
          <dt className="text-sm text-muted-foreground">{t('currentStatus')}</dt>
          <dd className="font-semibold">{label(shipment.lastStatus || shipment.status)}</dd>
          {shipment.lastEventAt ? (
            <dd className="text-sm text-muted-foreground">
              {t('updatedAt', { date: fmt.dateTime(shipment.lastEventAt) })}
            </dd>
          ) : null}
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <dt className="text-sm text-muted-foreground">
            {t('trackingNumberLabel')}
            {shipment.courier ? ` (${shipment.courier.toUpperCase()})` : null}
          </dt>
          <dd className="break-all font-semibold">
            {trackingNumber || t('trackingNumberMissing')}
          </dd>
          {trackingNumber ? (
            <dd className="mt-2">
              <Button type="button" variant="outline" size="sm" onClick={copyTrackingNumber}>
                <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {t('copy')}
              </Button>
            </dd>
          ) : null}
        </div>
      </dl>

      <section className="rounded-2xl border bg-card p-6">
        <h2 className="text-lg font-semibold">{t('history')}</h2>
        {events.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t('historyEmpty')}</p>
        ) : (
          <ol className="mt-4 space-y-4 border-l pl-5">
            {events.map((event) => (
              <li key={event.id} className="relative space-y-1">
                <span
                  className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold">{label(event.status)}</p>
                {event.description ? <p className="text-sm">{event.description}</p> : null}
                <p className="text-sm text-muted-foreground">
                  {[event.location, event.occurredAt ? fmt.dateTime(event.occurredAt) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {hasLocations ? (
        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">{t('map')}</h2>
          <TrackingMap tracking={events} />
        </section>
      ) : null}
    </>
  );
}
