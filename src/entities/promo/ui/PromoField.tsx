'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import { getVoucherErrorKey } from '../errors';
import { useApplyPromoMutation, useRemovePromoMutation } from '../hooks';
import { isPromoValidationKey, promoApplyInputSchema, type PromoApplyInput } from '../schemas';

import { useCartQuery } from '@/entities/cart/hooks';
import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';
import { GuardedButton } from '@/shared/ui/GuardedButton';

export interface PromoFieldProps {
  cartId: string;
  className?: string;
}

/** The cart's voucher: a code form, or the applied code with its server-priced discount. */
export function PromoField({ cartId, className }: PromoFieldProps) {
  const t = useTranslations('cart.promo');
  const { data: cart } = useCartQuery(cartId);
  const promo = cart?.promoInfo;

  return (
    <section className={cn('space-y-3 rounded-lg border p-4', className)}>
      <h2 className="text-base font-semibold">{t('title')}</h2>
      {promo ? (
        <AppliedPromo cartId={cartId} code={promo.code} discount={promo.discountValue} />
      ) : (
        <PromoForm cartId={cartId} />
      )}
    </section>
  );
}

function PromoForm({ cartId }: { cartId: string }) {
  const t = useTranslations('cart.promo');
  const inputId = useId();
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const { mutate, isPending } = useApplyPromoMutation(cartId);
  const form = useForm<PromoApplyInput>({
    resolver: zodResolver(promoApplyInputSchema),
    defaultValues: { code: '' },
  });

  // On success the cart gains the voucher and this form is replaced.
  const handleSubmit = form.handleSubmit((values) =>
    mutate(values, {
      onError: (error) => {
        const reason = getVoucherErrorKey(error);
        if (reason) form.setError('code', { type: 'server', message: t(`errors.${reason}`) });
      },
    }),
  );

  // Schema errors are catalog keys; server refusals are already translated.
  const rawError = form.formState.errors.code?.message;
  const errorMessage = isPromoValidationKey(rawError) ? t(`validation.${rawError}`) : rawError;

  return (
    <form className="space-y-2" onSubmit={handleSubmit} noValidate>
      <p id={helperId} className="text-sm text-muted-foreground">
        {t('helper')}
      </p>
      <label htmlFor={inputId} className="block text-sm font-medium">
        {t('inputLabel')}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          id={inputId}
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          {...form.register('code')}
          aria-describedby={errorMessage ? `${errorId} ${helperId}` : helperId}
          aria-invalid={errorMessage ? 'true' : undefined}
          readOnly={isPending}
          className="prm:no-anim w-full rounded-md border border-input bg-background px-3 py-2 text-sm uppercase shadow-sm transition-colors duration-150 ease-out placeholder:normal-case placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          placeholder={t('placeholder')}
        />
        <GuardedButton
          type="submit"
          size="sm"
          className="w-full sm:w-auto"
          isLoading={isPending}
          loadingLabel={t('applying')}
        >
          {t('apply')}
        </GuardedButton>
      </div>
      {errorMessage ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}

function AppliedPromo({
  cartId,
  code,
  discount,
}: {
  cartId: string;
  code: string;
  discount: number;
}) {
  const t = useTranslations('cart.promo');
  const fmt = useFormat();
  const { mutate, isPending } = useRemovePromoMutation(cartId);

  return (
    <div
      className={cn(
        'space-y-2 rounded-md border p-3 text-sm',
        discount > 0
          ? 'border-emerald-200/70 bg-emerald-50 text-emerald-900'
          : 'border-amber-200/70 bg-amber-50 text-amber-900',
      )}
    >
      {discount > 0 ? (
        <>
          <p className="font-medium">{t('appliedTitle', { code })}</p>
          <p>
            {t('discount')} <span className="font-semibold">{fmt.currency(discount)}</span>
          </p>
        </>
      ) : (
        // The API keeps the code on the cart but prices it at zero once it stops applying.
        <p role="status">{t('inactive', { code })}</p>
      )}
      <GuardedButton
        type="button"
        size="sm"
        variant="outline"
        isLoading={isPending}
        loadingLabel={t('removingCode')}
        onClick={() => mutate()}
      >
        {t('removeCode')}
      </GuardedButton>
    </div>
  );
}
