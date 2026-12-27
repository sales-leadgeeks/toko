import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { applyPromo, removePromo } from './api';
import { getVoucherErrorKey } from './errors';

import { useSingleFlight } from '@/hooks/use-single-flight';
import { queryKeys } from '@/lib/api/queryKeys';
import { useFormat } from '@/shared/i18n/use-format';
import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { captureSentryException, getSentry } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

function breadcrumb(message: string, data: Record<string, unknown>) {
  getSentry()?.addBreadcrumb?.({ category: 'promo', level: 'info', message, data });
}

/**
 * Applies a voucher and waits for the cart to be read again, because only the
 * cart has the new prices. A refusal is the caller's to show
 * (`getVoucherErrorKey`); anything else is reported here.
 */
export function useApplyPromoMutation(cartId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('cart.promo');
  const fmt = useFormat();

  const mutation = useMutation<{ discount: number }, Error, { code: string }>({
    mutationFn: ({ code }) => {
      breadcrumb('promo_apply', { cartId, code });
      return applyPromo(cartId, code);
    },
    onSuccess: async ({ discount }, { code }) => {
      capturePosthogEvent('promo_apply', { cartId, code, result: 'success', discount });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
      toast({
        id: `promo-apply-${cartId}`,
        variant: 'success',
        title: t('toast.applied'),
        description: t('savings', { amount: fmt.currency(discount) }),
      });
    },
    onError: (error, { code }) => {
      const reason = getVoucherErrorKey(error);
      capturePosthogEvent('promo_apply', { cartId, code, result: 'error', reason });
      if (reason) return;
      captureSentryException(error, {
        tags: { feature: 'promo', action: 'apply' },
        extra: { cartId, code },
      });
      toast({
        id: `promo-apply-${cartId}-error`,
        title: t('toast.applyFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}

export function useRemovePromoMutation(cartId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('cart.promo.toast');

  const mutation = useMutation<void, Error, void>({
    mutationFn: () => {
      breadcrumb('promo_remove', { cartId });
      return removePromo(cartId);
    },
    onSuccess: async () => {
      capturePosthogEvent('promo_remove', { cartId, result: 'success' });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
      toast({ id: `promo-remove-${cartId}`, title: t('removed') });
    },
    onError: (error) => {
      capturePosthogEvent('promo_remove', { cartId, result: 'error' });
      captureSentryException(error, {
        tags: { feature: 'promo', action: 'remove' },
        extra: { cartId },
      });
      toast({
        id: `promo-remove-${cartId}-error`,
        title: t('removeFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}
