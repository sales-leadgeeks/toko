'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
} from '@/components/admin/admin-ui';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAdminCustomers, useAdminSubscribers } from '@/entities/admin/hooks';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { usePagedList } from '@/entities/admin/use-paged-list';

const PAGE_SIZE = 25;

function CustomerList() {
  const t = useTranslations('admin.customers');
  const { day } = useAdminFormat();
  const canSeeOrders = useAdminAccess().can('orders:read');
  const query = useAdminCustomers();
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const customers = (query.data ?? []).filter(
    (customer) => !term || `${customer.name} ${customer.email}`.toLowerCase().includes(term),
  );
  const { page, setPage, totalPages, pageItems } = usePagedList(customers, PAGE_SIZE);

  if (query.isLoading) return <AdminLoading label={t('loading')} />;
  if (query.isError && !query.data)
    return <AdminError error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            className="pl-10"
            aria-label={t('search')}
            placeholder={t('search')}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t('count', { count: customers.length })}
        </p>
      </div>
      {customers.length === 0 ? (
        <AdminEmpty message={term ? t('noMatches') : t('empty')} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {pageItems.map((customer) => (
                <li
                  key={customer.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                  data-testid="admin-customer-row"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{customer.name}</p>
                    <p className="break-all text-sm text-muted-foreground">{customer.email}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-sm">
                    <span className="text-muted-foreground">
                      {t('joined', { date: day(customer.createdAt) })}
                    </span>
                    {canSeeOrders ? (
                      <Link
                        href={`/admin/orders?customer=${encodeURIComponent(customer.id)}` as never}
                        className="font-medium underline-offset-4 hover:underline"
                        aria-label={t('ordersOf', { name: customer.name })}
                      >
                        {t('orders')}
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <AdminPagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              className="mt-0 border-t p-4"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SubscriberList() {
  const t = useTranslations('admin.customers.newsletter');
  const { day } = useAdminFormat();
  const [page, setPage] = useState(1);
  const query = useAdminSubscribers({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const subscribers = query.data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / PAGE_SIZE));

  if (query.isLoading) return <AdminLoading />;
  if (query.isError && !query.data)
    return <AdminError error={query.error} onRetry={() => void query.refetch()} />;
  if (subscribers.length === 0 && page === 1) return <AdminEmpty message={t('empty')} />;

  return (
    <Card>
      <CardContent className="p-0">
        <ul className="divide-y">
          {subscribers.map((subscriber) => (
            <li
              key={subscriber.id}
              className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
              data-testid="admin-subscriber-row"
            >
              <p className="break-all font-medium">{subscriber.email}</p>
              <p className="text-sm text-muted-foreground">
                {subscriber.status === 'SUBSCRIBED'
                  ? t('since', { date: day(subscriber.createdAt) })
                  : t('unsubscribed')}
              </p>
            </li>
          ))}
        </ul>
        <AdminPagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          disabled={query.isFetching}
          className="mt-0 border-t p-4"
        />
      </CardContent>
    </Card>
  );
}

export default function CustomersPage() {
  const t = useTranslations('admin.customers');
  return (
    <div className="space-y-6">
      <AdminPageHeader title={t('title')} description={t('description')} />
      <Tabs defaultValue="customers">
        <TabsList>
          <TabsTrigger value="customers">{t('tabs.customers')}</TabsTrigger>
          <TabsTrigger value="newsletter">{t('tabs.newsletter')}</TabsTrigger>
        </TabsList>
        <TabsContent value="customers" className="mt-4">
          <CustomerList />
        </TabsContent>
        <TabsContent value="newsletter" className="mt-4">
          <SubscriberList />
        </TabsContent>
      </Tabs>
    </div>
  );
}
