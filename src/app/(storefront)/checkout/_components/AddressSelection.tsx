'use client';

import { useTranslations } from 'next-intl';

import { formatAddressText } from '../_lib/address';

import { Button } from '@/components/ui/button';
import type { Address as SavedAddress } from '@/entities/address/types';
import { cn } from '@/lib/utils';
import { DelayedLoader } from '@/shared/ui/DelayedLoader';
import { QueryError } from '@/shared/ui/QueryError';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

const MAX_QUICK_PICKS = 2;

/** The first few addresses, always with the one the order ships to. */
function quickPicks(addresses: SavedAddress[], selected: SavedAddress | null): SavedAddress[] {
  const first = addresses.slice(0, MAX_QUICK_PICKS);
  if (!selected || first.some((address) => address.id === selected.id)) return first;
  return [selected, ...first.slice(0, MAX_QUICK_PICKS - 1)];
}

export function ShippingAddressSection({
  addresses,
  selectedAddress,
  selectedAddressId,
  isAddressLoading,
  loadError,
  onRetry,
  isQuotePending,
  announcement,
  onManage,
  onSelect,
}: {
  addresses: SavedAddress[];
  selectedAddress: SavedAddress | null;
  selectedAddressId: string | null;
  isAddressLoading: boolean;
  /** The list could not be loaded, which is not the same as having no address. */
  loadError: unknown;
  onRetry: () => void;
  isQuotePending: boolean;
  announcement: string;
  onManage: () => void;
  onSelect: (address: SavedAddress) => void;
}) {
  const t = useTranslations('checkout.addressSelection');
  return (
    <section className="space-y-4 rounded-lg border p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{t('title')}</h2>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onManage}>
            {t('manage')}
          </Button>
        </div>
      </div>
      {addresses.length > 0 ? (
        <>
          <AddressSelectionList
            addresses={quickPicks(addresses, selectedAddress)}
            selectedId={selectedAddressId}
            onSelect={onSelect}
            isBusy={isQuotePending}
          />
          <DelayedLoader
            active={isQuotePending}
            label={t('loadingShipping')}
            className="text-xs text-muted-foreground"
          />
          {addresses.length > MAX_QUICK_PICKS ? (
            <Button type="button" variant="ghost" size="sm" onClick={onManage}>
              {t('viewAll')}
            </Button>
          ) : null}
        </>
      ) : isAddressLoading ? (
        <AddressSelectorSkeleton />
      ) : loadError ? (
        <QueryError title={t('loadFailed')} error={loadError} onRetry={onRetry} />
      ) : (
        <div className="rounded-lg border border-dashed border-muted-foreground/40 p-4 text-sm text-muted-foreground">
          {t('empty')}
          <div className="mt-3">
            <Button size="sm" onClick={onManage}>
              {t('add')}
            </Button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}

export function AddressSelectionList({
  addresses,
  selectedId,
  onSelect,
  isBusy,
}: {
  addresses: SavedAddress[];
  selectedId: string | null;
  onSelect: (address: SavedAddress) => Promise<void> | void;
  isBusy: boolean;
}) {
  const t = useTranslations('checkout.addressSelection');
  if (!addresses.length) {
    return null;
  }

  return (
    <div role="radiogroup" aria-label={t('title')} className="grid gap-3 md:grid-cols-2">
      {addresses.map((address) => {
        const isActive = selectedId === address.id;
        return (
          <button
            key={address.id}
            type="button"
            data-address-item=""
            role="radio"
            aria-checked={isActive}
            disabled={isBusy && isActive}
            onClick={() => {
              void onSelect(address);
            }}
            className={cn(
              'text-left',
              'rounded-lg border p-4 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              isActive ? 'border-primary bg-primary/5 shadow-sm' : 'hover:border-primary/60',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-foreground">{address.receiverName}</p>
              {isActive ? (
                <span className="text-xs font-medium text-primary">{t('inUse')}</span>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{address.phone}</p>
            {address.isDefault ? (
              <p className="mt-1 text-xs font-medium text-success">{t('primary')}</p>
            ) : null}
            <p className="mt-2 text-sm text-muted-foreground">
              {formatAddressText(
                address.addressLine1,
                address.addressLine2,
                address.city,
                address.province,
                address.postalCode,
              )}
            </p>
          </button>
        );
      })}
    </div>
  );
}

export function AddressSelectorSkeleton() {
  return (
    <div className="space-y-3 rounded-lg border border-dashed border-muted-foreground/40 p-4">
      <BaseSkeleton className="h-5 w-1/3" />
      <BaseSkeleton className="h-4 w-2/3" />
      <BaseSkeleton className="h-3 w-full" />
      <BaseSkeleton className="h-3 w-3/4" />
    </div>
  );
}
