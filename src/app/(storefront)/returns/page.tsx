'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useId, useState } from 'react';

import { useAuth } from '@/components/providers/AuthProvider';
import { SignInRequired } from '@/components/sign-in-required';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RETURNS_KEY, useMyReturnsQuery } from '@/entities/orders/api/returns';
import { RETURNABLE_ORDER_STATUSES } from '@/entities/orders/returns';
import {
  OrderSelect,
  referenceForOrderId,
  useMyRecentOrders,
} from '@/entities/orders/ui/OrderSelect';
import { ApiClientError } from '@/lib/api/apiClient';
import { customerOperationsApi } from '@/lib/api/services/customerOperations';
import { humanizeStatus, returnStatusLabel } from '@/shared/i18n/status';
import { useFormat } from '@/shared/i18n/use-format';
import {
  isIdempotentReplay,
  isOrderIdempotencyEnabled,
  useIdempotencyKey,
} from '@/shared/lib/idempotency';
import { QueryError } from '@/shared/ui/QueryError';

export default function ReturnsPage() {
  const t = useTranslations('account.returns');
  const tCommon = useTranslations('common');
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <div className="py-16 text-center">{tCommon('loading')}</div>;
  if (!isAuthenticated) {
    return <SignInRequired title={t('title')} description={t('guestDescription')} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <Suspense fallback={null}>
        <ReturnForm />
      </Suspense>
      <ReturnList />
    </div>
  );
}

type Notice = { tone: 'success' | 'error'; text: string };

function failureKey(error: unknown) {
  const code = error instanceof ApiClientError ? error.code : undefined;
  if (code === 'RETURN_EXISTS') return 'errors.exists';
  if (code === 'RETURN_NOT_ALLOWED') return 'errors.notAllowed';
  return 'createFailed';
}

function ReturnForm() {
  const t = useTranslations('account.returns');
  const formId = useId();
  const requestedOrderId = useSearchParams()?.get('orderId') ?? '';
  const queryClient = useQueryClient();
  const {
    orders,
    isLoading: ordersLoading,
    error: ordersError,
    refetch: refetchOrders,
  } = useMyRecentOrders(requestedOrderId);
  const returnable = orders.filter((order) =>
    RETURNABLE_ORDER_STATUSES.includes(order.status.toLowerCase()),
  );
  const [orderId, setOrderId] = useState(requestedOrderId);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const idempotency = useIdempotencyKey({ enabled: isOrderIdempotencyEnabled() });

  const finish = async (text: string) => {
    setOrderId('');
    setReason('');
    setNotes('');
    setNotice({ tone: 'success', text });
    await queryClient.invalidateQueries({ queryKey: RETURNS_KEY });
  };

  const createReturn = useMutation({
    mutationFn: (input: { orderId: string; reason: string; notes: string }) =>
      // Same form contents after a network failure -> same key, so the API can drop a duplicate.
      customerOperationsApi.createReturn(input.orderId, input.reason, input.notes, {
        idempotencyKey: idempotency.getKey(JSON.stringify(input)),
      }),
    onSuccess: () => {
      idempotency.settle();
      return finish(t('created'));
    },
    onError: (error) => {
      idempotency.settle(error);
      // An earlier attempt with this key already reached the server; show what it created.
      if (isIdempotentReplay(error)) return finish(t('alreadySubmitted'));
      setNotice({ tone: 'error', text: t(failureKey(error)) });
      return undefined;
    },
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (createReturn.isPending) return;
    setNotice(null);
    createReturn.mutate({ orderId, reason: reason.trim(), notes: notes.trim() });
  };

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">{t('formTitle')}</h2>
      </CardHeader>
      <CardContent className="space-y-4">
        {ordersError && returnable.length === 0 ? (
          <QueryError
            title={t('ordersFailed')}
            error={ordersError}
            onRetry={() => void refetchOrders()}
          />
        ) : !ordersLoading && returnable.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noReturnableOrders')}</p>
        ) : (
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${formId}-order`}>{t('orderNumber')}</Label>
              <OrderSelect
                id={`${formId}-order`}
                orders={returnable}
                value={orderId}
                onChange={setOrderId}
                placeholder={t('orderPlaceholder')}
                disabled={ordersLoading}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${formId}-reason`}>{t('reason')}</Label>
              <Input
                id={`${formId}-reason`}
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                readOnly={createReturn.isPending}
                placeholder={t('reasonPlaceholder')}
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={`${formId}-notes`}>{t('notes')}</Label>
              <Textarea
                id={`${formId}-notes`}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                readOnly={createReturn.isPending}
                rows={3}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={createReturn.isPending}>
                {createReturn.isPending ? t('sending') : t('submit')}
              </Button>
            </div>
          </form>
        )}
        {notice ? (
          <p
            role={notice.tone === 'error' ? 'alert' : 'status'}
            className={
              notice.tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-success'
            }
          >
            {notice.text}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ReturnList() {
  const t = useTranslations('account.returns');
  const tAccount = useTranslations('account');
  const tCommon = useTranslations('common');
  const fmt = useFormat();
  const { orders } = useMyRecentOrders();
  const { data: returns, isLoading, isError, refetch } = useMyReturnsQuery({ enabled: true });

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">{t('listTitle')}</h2>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p role="status">{tCommon('loading')}</p>
        ) : isError && !returns ? (
          <div role="alert" className="space-y-3">
            <p className="text-sm text-destructive">{t('loadFailed')}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t('retry')}
            </Button>
          </div>
        ) : !returns?.length ? (
          <p className="text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul className="space-y-3">
            {returns.map((item) => (
              <li
                key={item.id}
                data-testid="return-item"
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {t('order', { number: referenceForOrderId(orders, item.orderId) })}
                  </p>
                  <p className="break-words text-sm">{item.reason}</p>
                  {item.notes ? (
                    <p className="break-words text-sm text-muted-foreground">{item.notes}</p>
                  ) : null}
                  <p className="text-sm text-muted-foreground">{fmt.dateTime(item.createdAt)}</p>
                </div>
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
                  {returnStatusLabel(tAccount, item.status) ?? humanizeStatus(item.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
