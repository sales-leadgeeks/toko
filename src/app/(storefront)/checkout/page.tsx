'use client';
/* eslint-disable react-hooks/set-state-in-effect -- B3 is a behaviour-preserving split; these effects
   sync client-only storage and query data into state exactly as before the refactor. */

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { AddressManagerDialog } from './_components/AddressManagerDialog';
import { ShippingAddressSection } from './_components/AddressSelection';
import { CheckoutPageSkeleton } from './_components/CheckoutPageSkeleton';
import {
  CheckoutHeader,
  CheckoutProceedActions,
  OrderNotesSection,
  PaymentMethodSection,
  ShippingOptionsSection,
} from './_components/CheckoutSections';
import type { CheckoutSummaryState } from './_components/CheckoutSummaryPanel';
import { MobileTotalBar } from './_components/MobileTotalBar';
import {
  OrderSummarySkeleton,
  PaymentMethodSelectorSkeleton,
  ShippingOptionsSkeleton,
} from './_components/Skeletons';
import { TotalChangedDialog } from './_components/TotalChangedDialog';
import { mapAddressToCheckout, trackCheckoutAddressSelect } from './_lib/address';
import {
  findShippingOption,
  getCartSignature,
  getCartVersion,
  getFallbackShippingId,
  getProceedRule,
  getProceedRuleMessageKey,
  hasOutOfStockItem as cartHasOutOfStockItem,
  resolveAddressSelection,
} from './_lib/checkout';
import {
  clearCheckoutStepDraft,
  getCheckoutStepDraftKey,
  getQuoteStorageKey,
  loadCachedShippingQuote,
  loadCheckoutStepDraft,
  persistCheckoutStepDraft,
  saveCachedShippingQuote,
} from './_lib/session';
import { findPlacedOrder, getReviewRoute, goToPayment, submitCheckout } from './_lib/submit';

import { CustomerGuard } from '@/components/customer-guard';
import { useAuth } from '@/components/providers/AuthProvider';
import { useAddressListQuery } from '@/entities/address/hooks';
import { getGuestAddressOwnerId } from '@/entities/address/storage';
import type { Address as SavedAddress } from '@/entities/address/types';
import { useCartQuery } from '@/entities/cart/hooks';
import { getCartRefusal, useCartRefusalText } from '@/entities/cart/refusal';
import {
  getCheckoutErrorKey,
  useCheckoutDraftQuery,
  useCheckoutMutation,
  useFinishOrder,
  useShippingQuoteMutation,
} from '@/entities/checkout/api/hooks';
import type { CheckoutResponse, OrderDraft, ShippingOption } from '@/entities/checkout/api/hooks';
import { saveOrderDraft } from '@/entities/checkout/utils/draftStorage';
import { getVoucherErrorKey } from '@/entities/promo/errors';
import { PromoField } from '@/entities/promo/ui/PromoField';
import { queryKeys } from '@/lib/api/queryKeys';
import type { CartView } from '@/lib/api/schemas';
import type { PaymentMethod } from '@/lib/api/types';
import { useFormat } from '@/shared/i18n/use-format';
import { localStore } from '@/shared/lib/browser-storage';
import { useErrorMessage } from '@/shared/lib/error-messages';
import { emptyCart } from '@/shared/ui/empty-presets';
import { EmptyState } from '@/shared/ui/EmptyState';
import { QueryError } from '@/shared/ui/QueryError';
import { useToast } from '@/shared/ui/toast';
import { useCartStore } from '@/stores/cart-store';

const ShippingOptions = lazy(() =>
  import('./_components/ShippingOptions').then((mod) => ({ default: mod.ShippingOptions })),
);
const PaymentMethodSelector = lazy(() =>
  import('./_components/PaymentMethodSelector').then((mod) => ({
    default: mod.PaymentMethodSelector,
  })),
);
const CheckoutSummaryPanel = lazy(() =>
  import('./_components/CheckoutSummaryPanel').then((mod) => ({
    default: mod.CheckoutSummaryPanel,
  })),
);

const EMPTY_ADDRESSES: SavedAddress[] = [];

export default function CheckoutPage() {
  return (
    <CustomerGuard fallback={<CheckoutPageSkeleton />}>
      <Checkout />
    </CustomerGuard>
  );
}

function Checkout() {
  const tEmpty = useTranslations('common.empty');
  const t = useTranslations('checkout');
  const errorMessage = useErrorMessage();
  const refusalText = useCartRefusalText();
  const tPromo = useTranslations('cart.promo');
  const queryClient = useQueryClient();
  const fmt = useFormat();
  const { user } = useAuth();
  const router = useRouter();
  const storedCartId = useCartStore((state) => state.cartId);
  const {
    data: cart,
    isLoading: isCartLoading,
    isFetching: isCartFetching,
    error: cartError,
    refetch: refetchCart,
  } = useCartQuery(storedCartId || undefined);
  const {
    mutateAsync: fetchShippingQuote,
    isPending: isShippingQuotePending,
    error: shippingQuoteError,
  } = useShippingQuoteMutation();
  const checkoutMutation = useCheckoutMutation();
  const finishOrder = useFinishOrder();
  const { toast } = useToast();
  const tCart = useTranslations('cart.view');
  /** An order whose total differs from the one shown; the customer decides about it. */
  const [changedOrder, setChangedOrder] = useState<{
    order: CheckoutResponse;
    expectedTotal: number;
    cart: CartView;
  } | null>(null);
  /** From the click until its outcome is on screen, so nothing is ordered twice in between. */
  const [isOrdering, setIsOrdering] = useState(false);
  const [hasCartChanged, setHasCartChanged] = useState(false);
  /** The order this page is leaving for: its cart is gone, which must not lead back to /cart. */
  const [leavingOrderId, setLeavingOrderId] = useState<string | null>(null);

  const [selectedShippingId, setSelectedShippingId] = useState<string | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod | null>(
    'bank_transfer',
  );
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [isUsingCachedQuote, setIsUsingCachedQuote] = useState(false);
  /** The step draft that was read; nothing is chosen or stored before. */
  const [loadedDraftKey, setLoadedDraftKey] = useState<string | null>(null);
  const [localStoredCartId, setLocalStoredCartId] = useState<string | null>(null);
  const [storageChecked, setStorageChecked] = useState(false);
  const [addressOwnerId, setAddressOwnerId] = useState<string | null>(null);
  const {
    data: addresses = EMPTY_ADDRESSES,
    isLoading: isAddressLoading,
    error: addressError,
    refetch: refetchAddresses,
  } = useAddressListQuery(addressOwnerId);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<SavedAddress | null>(null);
  const [addressAnnouncement, setAddressAnnouncement] = useState('');
  const [isAddressManagerOpen, setAddressManagerOpen] = useState(false);
  const [lastQuoteUpdatedAt, setLastQuoteUpdatedAt] = useState<number | null>(null);
  const lastQuoteKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const existingCartId = localStore.get('cartId');
    if (existingCartId) {
      setLocalStoredCartId(existingCartId);
    }
    setStorageChecked(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (cart?.id) {
      localStore.set('cartId', cart.id);
      setLocalStoredCartId(cart.id);
    }
  }, [cart?.id]);

  const activeCartId = cart?.id ?? storedCartId ?? localStoredCartId ?? null;
  const hasCartItems = (cart?.items.length ?? 0) > 0;
  const cartSignature = useMemo(() => getCartSignature(cart?.items), [cart?.items]);
  const hasOutOfStockItem = useMemo(() => cartHasOutOfStockItem(cart?.items), [cart?.items]);
  const quoteStorageKey = useMemo(
    () =>
      activeCartId && selectedAddress ? getQuoteStorageKey(activeCartId, selectedAddress) : null,
    [activeCartId, selectedAddress],
  );
  const checkoutDraftKey = useMemo(
    () => (activeCartId ? getCheckoutStepDraftKey(activeCartId) : null),
    [activeCartId],
  );

  useEffect(() => {
    // If user is logged in, use their ID
    if (user) {
      setAddressOwnerId(user.id);
      return;
    }

    // Otherwise check for guest ID
    if (typeof window !== 'undefined') {
      setAddressOwnerId(getGuestAddressOwnerId());
    }
  }, [user]);

  useEffect(() => {
    if (storageChecked && !leavingOrderId && cart && cart.items.length === 0) {
      router.replace('/cart');
    }
  }, [storageChecked, leavingOrderId, cart, router]);

  useEffect(() => {
    if (!leavingOrderId) return;
    // Back from the payment provider can restore this page as it was left.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.replace(getReviewRoute(leavingOrderId));
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [leavingOrderId]);

  useEffect(() => {
    const cached = loadCachedShippingQuote(quoteStorageKey, cartSignature);
    if (!cached) {
      setShippingOptions([]);
      setIsUsingCachedQuote(false);
      return;
    }
    setShippingOptions(cached.options);
    setLastQuoteUpdatedAt(cached.updatedAt);
    setIsUsingCachedQuote(true);
  }, [cartSignature, quoteStorageKey]);

  useEffect(() => {
    if (!checkoutDraftKey) return;
    // Missing or invalid draft payloads are ignored.
    const draft = loadCheckoutStepDraft(checkoutDraftKey);
    if (draft?.addressId) setSelectedAddressId(draft.addressId);
    if (draft?.shippingId) setSelectedShippingId(draft.shippingId);
    if (draft?.paymentMethod) setSelectedPaymentMethod(draft.paymentMethod);
    setLoadedDraftKey(checkoutDraftKey);
  }, [checkoutDraftKey]);

  const isDraftLoaded = checkoutDraftKey !== null && loadedDraftKey === checkoutDraftKey;

  useEffect(() => {
    if (!isDraftLoaded || leavingOrderId) {
      return;
    }
    persistCheckoutStepDraft(checkoutDraftKey, {
      addressId: selectedAddressId ?? undefined,
      shippingId: selectedShippingId ?? undefined,
      paymentMethod: selectedPaymentMethod ?? undefined,
    });
  }, [
    checkoutDraftKey,
    isDraftLoaded,
    leavingOrderId,
    selectedAddressId,
    selectedPaymentMethod,
    selectedShippingId,
  ]);

  const requestShippingQuote = useCallback(
    async (address: SavedAddress, options: { selectDefault?: boolean } = {}) => {
      if (!activeCartId || !hasCartItems) {
        return;
      }

      const quoteKey = `${activeCartId}:${address.id}:${address.city}:${cartSignature}`;
      lastQuoteKeyRef.current = quoteKey;
      try {
        const result = await fetchShippingQuote({
          cartId: activeCartId,
          address: mapAddressToCheckout(address),
        });
        // Another address was chosen meanwhile; its own quote follows.
        if (lastQuoteKeyRef.current !== quoteKey) return;
        const updatedAt = Date.now();
        setShippingOptions(result);
        setLastQuoteUpdatedAt(updatedAt);
        setIsUsingCachedQuote(false);
        saveCachedShippingQuote(getQuoteStorageKey(activeCartId, address), {
          cartSignature,
          updatedAt,
          options: result,
        });
        if (options.selectDefault) {
          setSelectedShippingId(result[0]?.id ?? null);
        }
      } catch (error) {
        console.error('Failed to refresh shipping quote', error);
      }
    },
    [activeCartId, cartSignature, fetchShippingQuote, hasCartItems],
  );

  const handleAddressSelection = useCallback(
    async (address: SavedAddress, options: { announce?: boolean } = {}) => {
      setSelectedAddressId(address.id);
      setSelectedAddress(address);
      setSelectedShippingId(null);
      setLastQuoteUpdatedAt(null);
      setShippingOptions([]);
      setIsUsingCachedQuote(false);
      if (options.announce !== false) {
        setAddressAnnouncement(t('addressSelection.announcement', { name: address.receiverName }));
      }
      trackCheckoutAddressSelect(address);
      if (!activeCartId) {
        return;
      }
      await requestShippingQuote(address, { selectDefault: true });
    },
    [activeCartId, requestShippingQuote, t],
  );

  useEffect(() => {
    if (!selectedAddress || !activeCartId) {
      setLastQuoteUpdatedAt(null);
      return;
    }

    if (isShippingQuotePending) {
      return;
    }

    const nextKey = `${activeCartId}:${selectedAddress.id}:${selectedAddress.city}:${cartSignature}`;
    if (lastQuoteKeyRef.current === nextKey) {
      return;
    }

    void requestShippingQuote(selectedAddress);
  }, [activeCartId, cartSignature, requestShippingQuote, selectedAddress, isShippingQuotePending]);

  useEffect(() => {
    // Deciding before the owner and the stored choice are known would replace that choice.
    if (!addressOwnerId || !isDraftLoaded) return;
    const decision = resolveAddressSelection(
      addresses,
      selectedAddressId,
      isAddressLoading || addressError !== null,
    );
    if (decision.type === 'clear') {
      setSelectedAddress(null);
      setSelectedAddressId(null);
      setShippingOptions([]);
      setIsUsingCachedQuote(false);
    } else if (decision.type === 'keep') {
      setSelectedAddress(decision.address);
    } else if (decision.type === 'select') {
      void handleAddressSelection(decision.address, { announce: false });
    }
  }, [
    addressError,
    addressOwnerId,
    addresses,
    handleAddressSelection,
    isAddressLoading,
    isDraftLoaded,
    selectedAddressId,
  ]);

  useEffect(() => {
    const nextShippingId = getFallbackShippingId(shippingOptions, selectedShippingId);
    if (nextShippingId !== undefined) {
      setSelectedShippingId(nextShippingId);
    }
  }, [selectedShippingId, shippingOptions]);

  const selectedShippingOption = useMemo<ShippingOption | null>(
    () => findShippingOption(shippingOptions, selectedShippingId),
    [selectedShippingId, shippingOptions],
  );

  // Any change to the cart asks the server for a new draft.
  const cartVersion = getCartVersion(cart);
  const draftQuery = useCheckoutDraftQuery({
    // The API refuses to price an empty cart; the page is about to go back to /cart.
    cartId: hasCartItems ? activeCartId : null,
    shippingAddressId: selectedAddress?.id ?? null,
    addressVersion: selectedAddress?.updatedAt,
    shippingService: selectedShippingOption?.id ?? null,
    cartVersion,
  });
  const draft = draftQuery.data ?? null;
  // A draft only counts while it is for the current selection and not being refreshed.
  const hasCurrentDraft =
    draft !== null &&
    !draftQuery.isFetching &&
    draft.shippingOption.id === selectedShippingOption?.id &&
    draft.cartId === activeCartId;
  const isDraftTotalPayable = draft ? draft.totals.total > 0 : true;

  const lastQuoteLabel = useMemo(
    () => (lastQuoteUpdatedAt ? fmt.time(lastQuoteUpdatedAt) : null),
    [fmt, lastQuoteUpdatedAt],
  );

  const isProcessing = isOrdering || changedOrder !== null;
  const proceedLabel = isProcessing ? t('proceed.processing') : t('proceed.payNow');
  const proceedRule = getProceedRule({
    hasAddress: Boolean(selectedAddress),
    hasShippingOption: Boolean(selectedShippingOption),
    hasPaymentMethod: Boolean(selectedPaymentMethod),
    isProcessing,
    hasDraft: hasCurrentDraft,
    draftTotal: hasCurrentDraft ? draft?.totals.total : undefined,
  });
  const proceedHintDomId = useId();
  const proceedHintId = proceedRule.disabled ? proceedHintDomId : undefined;

  const checkoutErrorKey = getCheckoutErrorKey(checkoutMutation.error);
  const voucherErrorKey = getVoucherErrorKey(checkoutMutation.error);
  const cartRefusal = getCartRefusal(checkoutMutation.error);
  const checkoutErrorMessage = hasCartChanged
    ? t('errors.cartChanged')
    : checkoutErrorKey
      ? t(`errors.${checkoutErrorKey}`)
      : voucherErrorKey
        ? tPromo(`errors.${voucherErrorKey}`)
        : checkoutMutation.error
          ? (refusalText(
              checkoutMutation.error,
              cart?.items.find(({ productId }) => productId === cartRefusal?.productId)?.name,
            ) ?? errorMessage(checkoutMutation.error))
          : undefined;

  /** `acceptedDraft` is kept for the review page; not when the order was priced differently. */
  const leaveForPayment = (
    order: CheckoutResponse,
    orderedCart: CartView,
    acceptedDraft: OrderDraft | null,
  ) => {
    setLeavingOrderId(order.orderId);
    setChangedOrder(null);
    if (acceptedDraft) saveOrderDraft(order.orderId, acceptedDraft);
    clearCheckoutStepDraft(checkoutDraftKey);
    finishOrder(order, orderedCart);
    goToPayment(router, order);
  };

  const handleChangedOrderCancelled = () => {
    // The cart is still there. Its new prices show what has changed.
    setChangedOrder(null);
    checkoutMutation.reset();
    toast({ id: 'checkout-total-changed', description: t('totalChanged.cancelled') });
    void queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
    void draftQuery.refetch();
  };

  const placeOrder = async () => {
    if (!cart || !selectedAddress || !selectedPaymentMethod || !draft || !hasCurrentDraft) {
      return;
    }

    // The API orders whatever is in the cart by now, also what another tab or device added.
    setHasCartChanged(false);
    const { data: currentCart = cart } = await refetchCart();
    if (getCartVersion(currentCart) !== cartVersion) {
      checkoutMutation.reset();
      setHasCartChanged(true);
      return;
    }

    const result = await submitCheckout({
      mutateAsync: checkoutMutation.mutateAsync,
      router,
      addressId: selectedAddress.id,
      draft,
      paymentMethod: selectedPaymentMethod,
      notes: orderNotes,
      isSignedIn: Boolean(user),
    });

    if (result.order) {
      if (result.order.total === draft.totals.total) {
        leaveForPayment(result.order, currentCart, {
          ...draft,
          paymentMethod: selectedPaymentMethod,
        });
      } else {
        // Something changed in the last moment; the lines still in the cart are the ones ordered.
        const { data: orderedCart = currentCart } = await refetchCart();
        setChangedOrder({
          order: result.order,
          expectedTotal: draft.totals.total,
          cart: orderedCart,
        });
      }
      return;
    }

    const { error } = result;
    const errorKey = getCheckoutErrorKey(error);
    if (errorKey === 'alreadyOrdered') {
      // An earlier attempt reached the API although its answer never arrived.
      const order = await findPlacedOrder(draft.totals.total);
      if (order) leaveForPayment(order, currentCart, null);
      else router.push('/account/orders');
    } else if (errorKey === 'shippingCostChanged') {
      // The rate moved since the draft: quote again and price a new draft, so the
      // shopper sees (and then confirms) the new total before ordering.
      void requestShippingQuote(selectedAddress);
      void draftQuery.refetch();
    } else if (errorKey === 'shippingUnavailable' || errorKey === 'totalNotPayable') {
      void draftQuery.refetch();
    } else if (getVoucherErrorKey(error)) {
      // The voucher stopped applying since the draft. The refreshed cart shows it as
      // inactive, with the button that removes it, and re-prices the draft.
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
      void draftQuery.refetch();
    }
  };

  const handleCheckout = async () => {
    setIsOrdering(true);
    try {
      await placeOrder();
    } finally {
      setIsOrdering(false);
    }
  };

  const summaryState: CheckoutSummaryState = (() => {
    if (!selectedAddress || !selectedShippingOption) {
      return { status: 'pending' };
    }
    if (draftQuery.isError && !draftQuery.isFetching) {
      const errorKey = getCheckoutErrorKey(draftQuery.error);
      return {
        status: 'error',
        message: errorKey ? t(`errors.${errorKey}`) : errorMessage(draftQuery.error),
        onRetry: () => void draftQuery.refetch(),
      };
    }
    if (!draft || draft.shippingOption.id !== selectedShippingOption.id) {
      return { status: 'loading' };
    }
    return {
      status: 'ready',
      totals: draft.totals,
      notPayableMessage: isDraftTotalPayable ? null : t('errors.totalNotPayable'),
    };
  })();

  /** No options, and no answer yet either: neither a rate nor "none available". */
  const hasNoQuoteYet =
    shippingOptions.length === 0 &&
    !shippingQuoteError &&
    (isShippingQuotePending || lastQuoteUpdatedAt === null);

  const orderSummaryId = 'checkout-order-summary';

  const prefetchReview = () => {
    if (typeof router.prefetch === 'function') {
      void router.prefetch('/checkout/review');
    }
  };

  const handleMobileSummaryFocus = useCallback(() => {
    const target = document.getElementById(orderSummaryId);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [orderSummaryId]);

  const isCartBusy = isCartLoading || (!cart && isCartFetching);
  const isCheckoutLoading = !storageChecked || isCartBusy;

  if (isCheckoutLoading || leavingOrderId) {
    return <CheckoutPageSkeleton />;
  }

  if (cartError && !cart) {
    return (
      <QueryError
        title={tCart('loadFailed')}
        error={cartError}
        onRetry={() => void refetchCart()}
        className="mx-auto max-w-lg"
      />
    );
  }

  if (!activeCartId || !cart || cart.items.length === 0) {
    return <EmptyState {...emptyCart(tEmpty)} className="mx-auto max-w-lg" headingLevel={1} />;
  }

  return (
    <div className="space-y-8 pb-[calc(env(safe-area-inset-bottom)+5rem)]">
      <div className="grid gap-8 lg:grid-cols-[2fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-y-6">
        <div className="space-y-6">
          <CheckoutHeader />
          <ShippingAddressSection
            addresses={addresses}
            selectedAddress={selectedAddress}
            selectedAddressId={selectedAddressId}
            isAddressLoading={isAddressLoading}
            loadError={addressError}
            onRetry={() => void refetchAddresses()}
            isQuotePending={isShippingQuotePending}
            announcement={addressAnnouncement}
            onManage={() => setAddressManagerOpen(true)}
            onSelect={(address) => void handleAddressSelection(address)}
          />
          {selectedAddress ? (
            <ShippingOptionsSection
              isPending={isShippingQuotePending}
              lastQuoteLabel={lastQuoteLabel}
              isUsingCachedQuote={isUsingCachedQuote}
              refreshDisabled={!selectedAddress || !activeCartId || isShippingQuotePending}
              onRefresh={() => {
                if (selectedAddress && activeCartId) {
                  void requestShippingQuote(selectedAddress);
                }
              }}
            >
              {shippingQuoteError && !isShippingQuotePending ? (
                <p role="alert" className="text-sm text-destructive">
                  {shippingQuoteError.status >= 500
                    ? t('errors.shippingUnavailable')
                    : errorMessage(shippingQuoteError)}
                </p>
              ) : null}
              <Suspense fallback={<ShippingOptionsSkeleton />}>
                {hasNoQuoteYet ? (
                  <ShippingOptionsSkeleton />
                ) : shippingQuoteError && shippingOptions.length === 0 ? null : (
                  <ShippingOptions
                    options={shippingOptions}
                    selectedId={selectedShippingId ?? undefined}
                    onChange={(id) => setSelectedShippingId(id)}
                    disabled={isProcessing}
                  />
                )}
              </Suspense>
            </ShippingOptionsSection>
          ) : null}

          <PaymentMethodSection>
            <Suspense fallback={<PaymentMethodSelectorSkeleton />}>
              <PaymentMethodSelector
                selectedMethod={selectedPaymentMethod}
                onSelect={setSelectedPaymentMethod}
                disabled={isProcessing}
              />
            </Suspense>
          </PaymentMethodSection>

          <OrderNotesSection value={orderNotes} onChange={setOrderNotes} disabled={isProcessing} />
        </div>
        {/* Before the pay button on phones, beside everything from `lg`. */}
        <aside
          id={orderSummaryId}
          className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
        >
          <div className="space-y-6">
            <PromoField cartId={activeCartId} />
            <Suspense fallback={<OrderSummarySkeleton />}>
              <CheckoutSummaryPanel state={summaryState} />
            </Suspense>
          </div>
        </aside>
        <div>
          <CheckoutProceedActions
            errorMessage={checkoutErrorMessage}
            cartHint={
              cartRefusal
                ? t(`fixCart.${cartRefusal.reason}`)
                : hasCartChanged
                  ? t('fixCart.review')
                  : null
            }
            hasOutOfStockItem={hasOutOfStockItem}
            proceedLabel={proceedLabel}
            isProcessing={isProcessing}
            disabled={proceedRule.disabled}
            hintId={proceedHintId}
            hintMessage={
              proceedRule.disabled
                ? t(`rules.proceed.${getProceedRuleMessageKey(proceedRule.reasonCode)}`)
                : null
            }
            onCheckout={handleCheckout}
            onPrefetch={prefetchReview}
          />
        </div>
      </div>
      <AddressManagerDialog
        open={isAddressManagerOpen}
        onOpenChange={setAddressManagerOpen}
        ownerId={addressOwnerId}
        selectedAddressId={selectedAddressId}
        onSelect={handleAddressSelection}
      />
      {changedOrder ? (
        <TotalChangedDialog
          order={changedOrder.order}
          expectedTotal={changedOrder.expectedTotal}
          onAccept={() => leaveForPayment(changedOrder.order, changedOrder.cart, null)}
          onCancelled={handleChangedOrderCancelled}
        />
      ) : null}
      {summaryState.status === 'ready' ? (
        <MobileTotalBar
          total={summaryState.totals.total}
          onShowDetails={handleMobileSummaryFocus}
        />
      ) : null}
    </div>
  );
}
