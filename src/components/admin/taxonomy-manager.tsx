/**
 * Shared CRUD screen for the two flat taxonomies (categories and brands). Both
 * have identical backend shapes, so the page components only differ in their
 * `kind` (which selects the `admin.taxonomy.<kind>` copy), icon, and hooks.
 */
'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, type ComponentType } from 'react';

import { useAdminErrorMessage } from '@/components/admin/admin-access-ui';
import { AdminEmpty, AdminError, AdminLoading, AdminPageHeader } from '@/components/admin/admin-ui';
import { AdminField, AdminFormError, focusFirstInvalid } from '@/components/admin/form-field';
import { UnsavedChangesDialog } from '@/components/admin/unsaved-changes-dialog';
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
import { Input } from '@/components/ui/input';
import { catalogSaveError } from '@/entities/admin/catalog-errors';
import { slugify } from '@/entities/admin/slug';
import type { AdminTaxonomy, AdminTaxonomyInput } from '@/entities/admin/types';
import { useAdminAccess } from '@/entities/admin/use-admin-access';
import { isFormDirty, useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { useToast } from '@/shared/ui/toast';

interface TaxonomyQuery {
  data?: AdminTaxonomy[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

export interface TaxonomyManagerProps {
  /** Selects the copy under `admin.taxonomy.<kind>`. */
  kind: 'categories' | 'brands';
  icon: ComponentType<{ className?: string }>;
  query: TaxonomyQuery;
  createMutation: UseMutationResult<AdminTaxonomy, unknown, AdminTaxonomyInput, unknown>;
  updateMutation: UseMutationResult<
    AdminTaxonomy,
    unknown,
    { id: string; data: AdminTaxonomyInput },
    unknown
  >;
  deleteMutation: UseMutationResult<void, unknown, string, unknown>;
}

export function TaxonomyManager({
  kind,
  icon: Icon,
  query,
  createMutation,
  updateMutation,
  deleteMutation,
}: TaxonomyManagerProps) {
  const t = useTranslations('admin.taxonomy');
  const tKind = useTranslations(`admin.taxonomy.${kind}`);
  const tCommon = useTranslations('admin.common');
  const { toast } = useToast();
  const tErrors = useTranslations('admin.catalog.saveErrors');
  const adminErrorMessage = useAdminErrorMessage();
  const canWrite = useAdminAccess().can('catalog:write');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AdminTaxonomy | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminTaxonomy | null>(null);
  const [form, setForm] = useState({ name: '', slug: '' });
  /** What the open dialog started from; the unsaved-changes guard compares against it. */
  const [baselineForm, setBaselineForm] = useState({ name: '', slug: '' });
  /** Once the slug is hand-edited, stop deriving it from the name. */
  const [slugTouched, setSlugTouched] = useState(false);

  const [nameMissing, setNameMissing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const items = query.data ?? [];
  const saving = createMutation.isPending || updateMutation.isPending;

  const guard = useUnsavedChangesGuard(dialogOpen && isFormDirty(form, baselineForm));
  const closeDialog = () => {
    setDialogOpen(false);
    setEditing(null);
  };

  const openCreate = () => {
    setNameMissing(false);
    setFormError(null);
    setEditing(null);
    setForm({ name: '', slug: '' });
    setBaselineForm({ name: '', slug: '' });
    setSlugTouched(false);
    setDialogOpen(true);
  };

  const openEdit = (item: AdminTaxonomy) => {
    setNameMissing(false);
    setFormError(null);
    setEditing(item);
    setForm({ name: item.name, slug: item.slug });
    setBaselineForm({ name: item.name, slug: item.slug });
    setSlugTouched(true);
    setDialogOpen(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const name = form.name.trim();
    setFormError(null);
    if (!name) {
      setNameMissing(true);
      focusFirstInvalid(formRef.current);
      return;
    }
    const payload: AdminTaxonomyInput = {
      name,
      slug: form.slug.trim() || slugify(name),
    };

    try {
      if (editing) {
        // Only what changed: the list can be older than a colleague's edit of the other field.
        await updateMutation.mutateAsync({
          id: editing.id,
          data: {
            ...(payload.name !== baselineForm.name && { name: payload.name }),
            ...(payload.slug !== baselineForm.slug && { slug: payload.slug }),
          },
        });
        toast({ title: tKind('updated'), description: name, variant: 'success' });
      } else {
        await createMutation.mutateAsync(payload);
        toast({ title: tKind('created'), description: name, variant: 'success' });
      }
      setDialogOpen(false);
      setEditing(null);
    } catch (error) {
      const refused = catalogSaveError(error);
      setFormError(refused ? tErrors(refused) : adminErrorMessage(error, tKind('saveFailed')));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast({
        title: tKind('deleted'),
        description: deleteTarget.name,
        variant: 'success',
      });
    } catch (error) {
      const refused = catalogSaveError(error);
      toast({
        title: tKind('deleteFailed'),
        description: refused ? tErrors(refused) : adminErrorMessage(error, t('deleteFailedHint')),
        variant: 'destructive',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tKind('title')}
        description={tKind('description')}
        actions={
          canWrite ? (
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              {tKind('add')}
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <AdminLoading label={tKind('loading')} />
      ) : query.isError && !query.data ? (
        <AdminError error={query.error} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <AdminEmpty
          message={tKind('empty')}
          action={
            canWrite ? (
              <Button size="sm" onClick={openCreate}>
                {tKind('add')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <Card key={item.id} data-testid="admin-taxonomy-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle as="h2" className="truncate text-lg">
                  {item.name}
                </CardTitle>
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </CardHeader>
              <CardContent>
                <p className="mb-1 truncate text-sm text-muted-foreground">{item.slug}</p>
                <p className="text-sm">
                  {t.rich('productCount', {
                    count: item.productCount,
                    strong: (chunks) => <strong>{chunks}</strong>,
                  })}
                </p>
                {canWrite ? (
                  <div className="-ml-3 mt-3 flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('editName', { name: item.name })}
                      onClick={() => openEdit(item)}
                    >
                      <Edit className="mr-1 h-3 w-3" aria-hidden="true" />
                      {tCommon('edit')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      aria-label={t('deleteName', { name: item.name })}
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="mr-1 h-3 w-3" aria-hidden="true" />
                      {tCommon('delete')}
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => (open ? setDialogOpen(true) : guard.confirmNavigation(closeDialog))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? tKind('edit') : tKind('add')}</DialogTitle>
          </DialogHeader>
          <form ref={formRef} onSubmit={handleSave} noValidate className="space-y-4">
            <AdminFormError message={formError} />
            <AdminField
              id="taxonomy-name"
              label={t('name')}
              error={nameMissing ? t('nameRequired') : null}
            >
              {(control) => (
                <Input
                  {...control}
                  value={form.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setNameMissing(false);
                    setForm((current) => ({
                      name,
                      slug: slugTouched ? current.slug : slugify(name),
                    }));
                  }}
                  placeholder={tKind('namePlaceholder')}
                />
              )}
            </AdminField>
            <AdminField id="taxonomy-slug" label={t('slug')} hint={t('slugHint')}>
              {(control) => (
                <Input
                  {...control}
                  value={form.slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setForm((current) => ({ ...current, slug: event.target.value }));
                  }}
                  placeholder={tKind('slugPlaceholder')}
                />
              )}
            </AdminField>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => guard.confirmNavigation(closeDialog)}
              >
                {tCommon('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? tCommon('saving') : editing ? t('update') : t('create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tKind('delete')}</DialogTitle>
            <DialogDescription>
              {t.rich('deleteConfirm', {
                name: deleteTarget?.name ?? '',
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              {tCommon('cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? tCommon('deleting') : tCommon('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog guard={guard} />
    </div>
  );
}
