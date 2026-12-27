'use client';

import { Edit, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import {
  ActiveBadge,
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
} from '@/components/admin/admin-ui';
import { DeadLettersCard } from '@/components/admin/webhooks/dead-letters-card';
import { DeliveriesCard } from '@/components/admin/webhooks/deliveries-card';
import { WebhookDialog, useTopicLabel } from '@/components/admin/webhooks/webhook-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminWebhooks, useDeleteAdminWebhook } from '@/entities/admin/hooks';
import type { AdminWebhookEndpoint } from '@/entities/admin/types';
import { useFreshRow } from '@/entities/admin/use-fresh-row';
import { useToast } from '@/shared/ui/toast';

export default function WebhooksPage() {
  const t = useTranslations('admin.webhooks');
  const tCommon = useTranslations('admin.common');
  const topicLabel = useTopicLabel();
  const { toast } = useToast();
  const adminErrorMessage = useAdminErrorMessage();
  /** `null` is closed; `'new'` creates, an endpoint edits it. */
  const [dialog, setDialog] = useState<AdminWebhookEndpoint | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminWebhookEndpoint | null>(null);
  const query = useAdminWebhooks();
  const fresh = useFreshRow<AdminWebhookEndpoint>(async ({ id }) => {
    const { data, error } = await query.refetch();
    if (error) throw error;
    return data?.find((endpoint) => endpoint.id === id);
  });
  const openEdit = async (endpoint: AdminWebhookEndpoint) => {
    const current = await fresh.read(endpoint);
    // Another dialog can have been opened meanwhile; it stays.
    if (current) setDialog((open) => open ?? current);
  };
  const deleteWebhook = useDeleteAdminWebhook();
  const endpoints = query.data ?? [];

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteWebhook.mutateAsync(deleteTarget.id);
      toast({ title: t('toast.deleted'), description: deleteTarget.name, variant: 'success' });
    } catch (error) {
      toast({
        title: t('toast.deleteFailed'),
        description: adminErrorMessage(error, tCommon('unknownError')),
        variant: 'destructive',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button onClick={() => setDialog('new')}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('add')}
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle as="h2">{t('endpoints')}</CardTitle>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <AdminLoading label={t('loadingEndpoints')} />
          ) : query.isError && !query.data ? (
            <AdminError error={query.error} onRetry={() => void query.refetch()} />
          ) : endpoints.length === 0 ? (
            <AdminEmpty
              message={t('noEndpoints')}
              action={
                <Button size="sm" onClick={() => setDialog('new')}>
                  {t('add')}
                </Button>
              }
            />
          ) : (
            <Table className="table-cards">
              <TableHeader>
                <TableRow>
                  <TableHead>{t('columns.name')}</TableHead>
                  <TableHead>{t('columns.topics')}</TableHead>
                  <TableHead>{tCommon('status')}</TableHead>
                  <TableHead className="text-right">{tCommon('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {endpoints.map((endpoint) => (
                  <TableRow key={endpoint.id} data-testid="webhook-endpoint-row">
                    <TableCell>
                      <div>
                        <p className="font-medium">{endpoint.name}</p>
                        <p className="break-all text-xs text-muted-foreground">{endpoint.url}</p>
                      </div>
                    </TableCell>
                    <TableCell data-label={t('columns.topics')} className="text-sm">
                      {(endpoint.topics ?? []).map(topicLabel).join(', ') || '-'}
                    </TableCell>
                    <TableCell data-label={tCommon('status')}>
                      <ActiveBadge active={endpoint.active} />
                    </TableCell>
                    <TableCell data-label={tCommon('actions')} className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('editName', { name: endpoint.name })}
                          aria-busy={fresh.readingId === endpoint.id}
                          onClick={() => void openEdit(endpoint)}
                        >
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          aria-label={t('deleteName', { name: endpoint.name })}
                          onClick={() => setDeleteTarget(endpoint)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <DeliveriesCard endpoints={endpoints} />
      <DeadLettersCard />

      {dialog !== null ? (
        <WebhookDialog
          endpoint={dialog === 'new' ? null : dialog}
          onClose={() => setDialog(null)}
        />
      ) : null}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && !deleteWebhook.isPending && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('deleteTitle')}</DialogTitle>
            <DialogDescription>
              {t.rich('deleteConfirm', {
                name: deleteTarget?.name ?? '',
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteWebhook.isPending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleteWebhook.isPending}
            >
              {deleteWebhook.isPending ? tCommon('deleting') : tCommon('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
