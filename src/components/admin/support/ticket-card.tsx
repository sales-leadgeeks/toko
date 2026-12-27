'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminError, AdminLoading } from '@/components/admin/admin-ui';
import { AdminFormError } from '@/components/admin/form-field';
import { OrderReference } from '@/components/admin/orders/order-reference';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  useAdminTicketMessages,
  useSendAdminTicketMessage,
  useUpdateAdminTicket,
} from '@/entities/admin/hooks';
import type { SupportTicket, TicketStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { useAdminFormat } from '@/entities/admin/use-admin-format';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui/toast';

export const TICKET_STATUSES: TicketStatus[] = [
  'OPEN',
  'PENDING_AGENT',
  'PENDING_CUSTOMER',
  'RESOLVED',
  'CLOSED',
];

const STATUS_CLASSES: Record<TicketStatus, string> = {
  OPEN: 'border-warning-line bg-warning-soft text-warning',
  PENDING_AGENT: 'border-warning-line bg-warning-soft text-warning',
  PENDING_CUSTOMER: 'border-info-line bg-info-soft text-info',
  RESOLVED: 'border-success-line bg-success-soft text-success',
  CLOSED: 'bg-muted text-muted-foreground',
};

/** The customer is waiting for the store. */
export function needsReply(ticket: Pick<SupportTicket, 'status'>): boolean {
  return ticket.status === 'OPEN' || ticket.status === 'PENDING_AGENT';
}

function Conversation({ ticketId }: { ticketId: string }) {
  const t = useTranslations('admin.support');
  const { date } = useAdminFormat();
  const query = useAdminTicketMessages(ticketId);
  if (query.isLoading) return <AdminLoading label={t('loadingMessages')} />;
  if (query.isError && !query.data)
    return <AdminError error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <ol className="space-y-2 rounded-md bg-muted/40 p-3" aria-label={t('conversation')}>
      {(query.data ?? []).map((entry) => (
        <li
          key={entry.id}
          className={cn(
            'rounded-md border bg-background p-3 text-sm sm:max-w-[85%]',
            entry.authorType === 'agent' && 'sm:ml-auto',
          )}
        >
          <p className="mb-1 text-xs text-muted-foreground">
            {entry.authorType === 'customer' ? t('author.customer') : t('author.agent')} ·{' '}
            {date(entry.createdAt)}
          </p>
          <p className="whitespace-pre-wrap break-words">{entry.message}</p>
        </li>
      ))}
    </ol>
  );
}

/** One ticket; its conversation is only loaded while it is open. */
export function TicketCard({
  ticket,
  orderNumber,
  expanded,
  onToggle,
  draft,
  onDraftChange,
}: {
  ticket: SupportTicket;
  orderNumber?: string;
  expanded: boolean;
  onToggle: () => void;
  /** Kept by the page, so closing the card or changing the filter does not lose it. */
  draft: string;
  onDraftChange: (text: string) => void;
}) {
  const t = useTranslations('admin.support');
  const adminErrorMessage = useAdminErrorMessage({ preferFallback: true });
  const { toast } = useToast();
  const { date } = useAdminFormat();
  const canWrite = useAdminAccess().can('support:write');
  const updateTicket = useUpdateAdminTicket();
  const sendMessage = useSendAdminTicketMessage();
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const changeStatus = async (status: TicketStatus) => {
    setError(null);
    try {
      await updateTicket.mutateAsync({ id: ticket.id, status });
      toast({ title: t('statusUpdated', { status: t(`status.${status}`) }), variant: 'success' });
    } catch (failure) {
      setError(adminErrorMessage(failure, t('updateFailed')));
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || sendMessage.isPending) return;
    setError(null);
    try {
      await sendMessage.mutateAsync({ id: ticket.id, message });
      onDraftChange('');
      toast({ title: t('replySent'), variant: 'success' });
    } catch (failure) {
      setError(adminErrorMessage(failure, t('sendFailed')));
    }
  };

  return (
    <Card data-testid="admin-ticket" data-ticket-id={ticket.id}>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-medium">
              <button
                type="button"
                className="flex items-start gap-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-expanded={expanded}
                aria-controls={`${id}-body`}
                onClick={onToggle}
              >
                <ChevronDown
                  className={cn(
                    'mt-1 h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none',
                    !expanded && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
                <span className="break-words">{ticket.subject}</span>
              </button>
            </h2>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs text-muted-foreground">
              <Badge
                variant="outline"
                className={cn('font-medium', STATUS_CLASSES[ticket.status])}
                data-testid="admin-ticket-status"
                data-status={ticket.status}
              >
                {t(`status.${ticket.status}`)}
              </Badge>
              {ticket.priority !== 'NORMAL' ? (
                <span className="font-medium">
                  {t('priorityLabel', { priority: t(`priority.${ticket.priority}`) })}
                </span>
              ) : null}
              {ticket.orderId ? (
                <OrderReference orderId={ticket.orderId} orderNumber={orderNumber} />
              ) : null}
              <span>{t('updatedAt', { date: date(ticket.updatedAt) })}</span>
            </p>
          </div>
          {canWrite ? (
            <select
              value={ticket.status}
              disabled={updateTicket.isPending}
              onChange={(event) => void changeStatus(event.target.value as TicketStatus)}
              className="h-9 self-start rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              aria-label={t('statusLabel', { subject: ticket.subject })}
            >
              {TICKET_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`status.${status}`)}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <AdminFormError message={error} />
        <div id={`${id}-body`} hidden={!expanded} className="space-y-4">
          {expanded ? <Conversation ticketId={ticket.id} /> : null}
          {canWrite ? (
            <form onSubmit={send} className="space-y-2">
              <Label htmlFor={`${id}-reply`}>{t('replyPlaceholder')}</Label>
              <Textarea
                id={`${id}-reply`}
                rows={3}
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                readOnly={sendMessage.isPending}
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={!draft.trim() || sendMessage.isPending}>
                  {sendMessage.isPending ? t('sending') : t('send')}
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
