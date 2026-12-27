'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useId, useState, type FormEvent } from 'react';

import { useAuth } from '@/components/providers/AuthProvider';
import { SignInRequired } from '@/components/sign-in-required';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  OrderSelect,
  referenceForOrderId,
  useMyRecentOrders,
  type SelectableOrder,
} from '@/entities/orders/ui/OrderSelect';
import {
  useCreateTicketMutation,
  useMyTicketsQuery,
  useReplyToTicketMutation,
  useTicketMessagesQuery,
} from '@/entities/support/hooks';
import type { SupportTicket } from '@/lib/api/services/customerOperations';
import { cn } from '@/lib/utils';
import { humanizeStatus, ticketStatusLabel } from '@/shared/i18n/status';
import { useFormat } from '@/shared/i18n/use-format';

export default function SupportPage() {
  const t = useTranslations('account.support');
  const tAccount = useTranslations('account');
  const tCommon = useTranslations('common');
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <div className="py-16 text-center">{tCommon('loading')}</div>;
  if (!isAuthenticated) {
    return <SignInRequired title={t('title')} description={t('guestDescription')} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Breadcrumbs
        items={[
          { label: tAccount('breadcrumb.home'), href: '/' },
          { label: tAccount('breadcrumb.account'), href: '/account' },
          { label: t('title') },
        ]}
      />
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <Suspense fallback={null}>
        <NewTicketForm />
      </Suspense>
      <TicketList />
    </div>
  );
}

function NewTicketForm() {
  const t = useTranslations('account.support');
  const formId = useId();
  const searchParams = useSearchParams();
  const requestedOrderId = searchParams?.get('orderId') ?? '';
  const { orders, isLoading: ordersLoading, isError } = useMyRecentOrders(requestedOrderId);
  const [subject, setSubject] = useState(searchParams?.get('subject') ?? '');
  const [message, setMessage] = useState('');
  const [orderId, setOrderId] = useState(requestedOrderId);
  const createTicket = useCreateTicketMutation();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (createTicket.isPending) return;
    createTicket.mutate(
      {
        subject: subject.trim(),
        message: message.trim(),
        // The id can come from the address bar, so one that is not an order of this account is left
        // out. While that is not known, the API checks it.
        orderId:
          orders.some((order) => order.id === orderId) || ordersLoading || isError
            ? orderId || undefined
            : undefined,
      },
      {
        onSuccess: () => {
          setSubject('');
          setMessage('');
          setOrderId('');
        },
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">{t('newTicket')}</h2>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-subject`}>{t('subject')}</Label>
            <Input
              id={`${formId}-subject`}
              required
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              readOnly={createTicket.isPending}
            />
          </div>
          {orders.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor={`${formId}-order`}>{t('orderNumber')}</Label>
              <OrderSelect
                id={`${formId}-order`}
                orders={orders}
                value={orderId}
                onChange={setOrderId}
                placeholder={t('orderNone')}
              />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-message`}>{t('message')}</Label>
            <Textarea
              id={`${formId}-message`}
              required
              rows={4}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              readOnly={createTicket.isPending}
            />
          </div>
          <Button type="submit" disabled={createTicket.isPending}>
            {createTicket.isPending ? t('sending') : t('create')}
          </Button>
          {createTicket.isSuccess ? (
            <p role="status" className="text-sm text-success">
              {t('created')}
            </p>
          ) : null}
          {createTicket.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {t('createFailed')}
            </p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}

function TicketList() {
  const t = useTranslations('account.support');
  const tCommon = useTranslations('common');
  const { orders } = useMyRecentOrders();
  const { data: tickets, isLoading, isError, refetch } = useMyTicketsQuery({ enabled: true });

  return (
    <section className="space-y-4" aria-labelledby="my-tickets">
      <h2 id="my-tickets" className="text-lg font-semibold">
        {t('listTitle')}
      </h2>
      {isLoading ? (
        <p role="status">{tCommon('loading')}</p>
      ) : isError && !tickets ? (
        <div role="alert" className="space-y-3 rounded-xl border p-6">
          <p className="text-sm text-destructive">{t('loadFailed')}</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : !tickets?.length ? (
        <p className="rounded-xl border border-dashed p-6 text-muted-foreground">{t('empty')}</p>
      ) : (
        tickets.map((ticket, index) => (
          <Ticket key={ticket.id} ticket={ticket} orders={orders} defaultOpen={index === 0} />
        ))
      )}
    </section>
  );
}

function Ticket({
  ticket,
  orders,
  defaultOpen,
}: {
  ticket: SupportTicket;
  orders: SelectableOrder[];
  defaultOpen: boolean;
}) {
  const t = useTranslations('account.support');
  const tAccount = useTranslations('account');
  const fmt = useFormat();
  const [isOpen, setOpen] = useState(defaultOpen);
  // Both stay here, so that folding the ticket loses neither the text nor its sending.
  const [reply, setReply] = useState('');
  const sendReply = useReplyToTicketMutation(ticket.id);

  return (
    <details
      open={isOpen}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      data-testid="support-ticket"
      className="rounded-2xl border bg-card"
    >
      <summary className="cursor-pointer rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="font-semibold">{ticket.subject}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-foreground">
            {ticketStatusLabel(tAccount, ticket.status) ?? humanizeStatus(ticket.status)}
          </span>
          <span>{t('createdAt', { date: fmt.dateTime(ticket.createdAt) })}</span>
          {ticket.orderId ? (
            <span>{t('order', { number: referenceForOrderId(orders, ticket.orderId) })}</span>
          ) : null}
        </span>
      </summary>
      {isOpen ? (
        <Conversation
          ticket={ticket}
          reply={reply}
          onReplyChange={setReply}
          sendReply={sendReply}
        />
      ) : null}
    </details>
  );
}

function Conversation({
  ticket,
  reply,
  onReplyChange,
  sendReply,
}: {
  ticket: SupportTicket;
  reply: string;
  onReplyChange: (reply: string) => void;
  sendReply: ReturnType<typeof useReplyToTicketMutation>;
}) {
  const t = useTranslations('account.support');
  const tCommon = useTranslations('common');
  const fmt = useFormat();
  const replyId = useId();
  const {
    data: messages,
    isLoading,
    isError,
    refetch,
  } = useTicketMessagesQuery(ticket.id, {
    enabled: true,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = reply.trim();
    if (!text || sendReply.isPending) return;
    sendReply.mutate(text, { onSuccess: () => onReplyChange('') });
  };

  return (
    <div className="space-y-4 border-t p-5">
      {isLoading ? (
        <p role="status">{tCommon('loading')}</p>
      ) : isError && !messages ? (
        <div role="alert" className="space-y-3">
          <p className="text-sm text-destructive">{t('messagesFailed')}</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : (
        <ol aria-label={t('conversation', { subject: ticket.subject })} className="space-y-3">
          {(messages ?? []).map((entry) => (
            <li
              key={entry.id}
              className={cn(
                'w-fit max-w-[90%] rounded-2xl border px-4 py-3 text-sm',
                entry.authorType === 'customer' ? 'ml-auto bg-accent/50' : 'bg-background',
              )}
            >
              <p className="mb-1 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {entry.authorType === 'customer' ? t('you') : t('team')}
                </span>
                {' · '}
                <time dateTime={entry.createdAt}>{fmt.dateTime(entry.createdAt)}</time>
              </p>
              <p className="whitespace-pre-wrap break-words">{entry.message}</p>
            </li>
          ))}
        </ol>
      )}
      <form onSubmit={submit} className="space-y-2">
        <Label htmlFor={replyId}>{t('replyLabel')}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={replyId}
            value={reply}
            onChange={(event) => onReplyChange(event.target.value)}
            readOnly={sendReply.isPending}
            className="flex-1"
          />
          <Button type="submit" variant="outline" disabled={sendReply.isPending || !reply.trim()}>
            {sendReply.isPending ? t('sending') : t('send')}
          </Button>
        </div>
        {sendReply.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t('replyFailed')}
          </p>
        ) : null}
      </form>
    </div>
  );
}
