'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPagination,
} from '@/components/admin/admin-ui';
import { TICKET_STATUSES, TicketCard, needsReply } from '@/components/admin/support/ticket-card';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAdminOrderNumbers, useAdminTickets } from '@/entities/admin/hooks';
import type { TicketStatus } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { usePagedList } from '@/entities/admin/use-paged-list';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';

const PAGE_SIZE = 20;

type Filter = 'all' | 'needsReply' | TicketStatus;

export default function AdminSupportPage() {
  const t = useTranslations('admin.support');
  const canSeeOrders = useAdminAccess().can('orders:read');
  const ticketsQuery = useAdminTickets();
  const orderNumbers = useAdminOrderNumbers({ enabled: canSeeOrders });
  const [filter, setFilter] = useState<Filter>('all');
  /** Undefined until someone opens or closes a ticket; the first one is open until then. */
  const [openTicket, setOpenTicket] = useState<string | null | undefined>(undefined);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const guard = useUnsavedChangesGuard(Object.values(drafts).some((text) => text.trim() !== ''));

  const tickets = (ticketsQuery.data ?? []).filter((ticket) => {
    if (filter === 'all') return true;
    return filter === 'needsReply' ? needsReply(ticket) : ticket.status === filter;
  });
  const { page, setPage, totalPages, pageItems } = usePagedList(tickets, PAGE_SIZE);
  const expandedId = openTicket === undefined ? pageItems[0]?.id : openTicket;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Select
            value={filter}
            onValueChange={(value) => {
              setFilter(value as Filter);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-52" aria-label={t('filterLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allTickets')}</SelectItem>
              <SelectItem value="needsReply">{t('needsReply')}</SelectItem>
              {TICKET_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`status.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {ticketsQuery.isPending ? (
        <AdminLoading />
      ) : ticketsQuery.isError && !ticketsQuery.data ? (
        <AdminError error={ticketsQuery.error} onRetry={() => void ticketsQuery.refetch()} />
      ) : tickets.length === 0 ? (
        <AdminEmpty message={filter === 'all' ? t('empty') : t('emptyFiltered')} />
      ) : (
        <>
          <ul className="space-y-3">
            {pageItems.map((ticket) => (
              <li key={ticket.id}>
                <TicketCard
                  ticket={ticket}
                  orderNumber={ticket.orderId ? orderNumbers.get(ticket.orderId) : undefined}
                  expanded={ticket.id === expandedId}
                  onToggle={() => setOpenTicket(ticket.id === expandedId ? null : ticket.id)}
                  draft={drafts[ticket.id] ?? ''}
                  onDraftChange={(text) => {
                    // Stay with this ticket when another one moves to the top.
                    if (text) setOpenTicket(ticket.id);
                    setDrafts((current) => ({ ...current, [ticket.id]: text }));
                  }}
                />
              </li>
            ))}
          </ul>
          <AdminPagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
      <UnsavedChangesDialog guard={guard} />
    </div>
  );
}
