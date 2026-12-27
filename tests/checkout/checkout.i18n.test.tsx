import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { ShippingAddressSection } from '@/app/(storefront)/checkout/_components/AddressSelection';
import {
  CheckoutHeader,
  CheckoutProceedActions,
  OrderNotesSection,
  PaymentMethodSection,
  ShippingOptionsSection,
} from '@/app/(storefront)/checkout/_components/CheckoutSections';
import { MobileTotalBar } from '@/app/(storefront)/checkout/_components/MobileTotalBar';
import { OrderSummary } from '@/app/(storefront)/checkout/_components/OrderSummary';
import { PaymentMethodSelector } from '@/app/(storefront)/checkout/_components/PaymentMethodSelector';
import { ShippingOptions } from '@/app/(storefront)/checkout/_components/ShippingOptions';
import {
  getPayNowRuleMessageKey,
  getProceedRule,
  getProceedRuleMessageKey,
} from '@/app/(storefront)/checkout/_lib/checkout';
import { PaymentInstructionsPanel } from '@/app/(storefront)/checkout/review/_components/PaymentInstructionsPanel';
import {
  PaymentMethodPanel,
  PaymentStatusErrorAlert,
  ReviewAddressSection,
  ReviewHeader,
} from '@/app/(storefront)/checkout/review/_components/ReviewSections';
import { CheckoutStepper } from '@/components/checkout-stepper';
import type { Address } from '@/entities/address/types';
import { getPayNowRule } from '@/shared/lib/disabledRules';

const nav = vi.hoisted(() => ({ query: '' }));

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation');
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
    useSearchParams: () => new URLSearchParams(nav.query),
  };
});

const address: Address = {
  id: 'addr-1',
  receiverName: 'Jane Doe',
  phone: '08123456789',
  addressLine1: 'Jl. Senopati No. 12',
  city: 'Jakarta Selatan',
  province: 'DKI Jakarta',
  postalCode: '12120',
  country: 'ID',
  isDefault: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  nav.query = '';
  window.sessionStorage.clear();
});

describe('checkout step in English', () => {
  it('renders the header, stepper and section headings', () => {
    renderWithIntl(
      <>
        <CheckoutHeader />
        <ShippingOptionsSection
          isPending={false}
          lastQuoteLabel="10.30"
          isUsingCachedQuote
          refreshDisabled={false}
          onRefresh={() => {}}
        >
          <span />
        </ShippingOptionsSection>
        <PaymentMethodSection>
          <span />
        </PaymentMethodSection>
        <OrderNotesSection value="Ring twice" onChange={() => {}} disabled={false} />
      </>,
      { locale: 'en' },
    );

    expect(screen.getByRole('navigation', { name: 'Checkout progress' })).toBeInTheDocument();
    expect(screen.getByText('Address & Shipping')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Shipping Options' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh shipping cost' })).toBeInTheDocument();
    expect(screen.getByText('Last shipping quote 10.30')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Payment Method' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Order Notes (Optional)' })).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('Write your notes here... (max 500 characters)'),
    ).toBeInTheDocument();
    expect(screen.getByText('10/500')).toBeInTheDocument();
  });

  it('renders the address selection, shipping options and payment methods', () => {
    renderWithIntl(
      <>
        <ShippingAddressSection
          addresses={[address]}
          selectedAddress={address}
          selectedAddressId={address.id}
          isAddressLoading={false}
          loadError={null}
          onRetry={() => {}}
          isQuotePending={false}
          announcement=""
          onManage={() => {}}
          onSelect={() => {}}
        />
        <ShippingOptions
          options={[
            {
              id: 'jne-reg',
              courier: 'JNE',
              service: 'REG',
              etd: 'next week',
              cost: 15000,
            },
          ]}
          selectedId="jne-reg"
          onChange={() => {}}
        />
        <PaymentMethodSelector selectedMethod="credit_card" onSelect={() => {}} />
      </>,
      { locale: 'en' },
    );

    expect(screen.getByRole('heading', { name: 'Shipping address' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage addresses' })).toBeInTheDocument();
    expect(screen.getByText('Primary address')).toBeInTheDocument();
    expect(screen.getByText('In use')).toBeInTheDocument();
    expect(screen.getByText('Estimated arrival next week')).toBeInTheDocument();
    const card = screen.getByRole('radio', { name: /Credit Card/ });
    expect(within(card).getByText('Pay with a credit card')).toBeInTheDocument();
    expect(within(card).getByText('Selected')).toBeInTheDocument();
    expect(screen.getByText('Bank Transfer')).toBeInTheDocument();
  });

  it('renders the proceed actions with a translated disabled hint', () => {
    const rule = getProceedRule({
      hasAddress: true,
      hasShippingOption: true,
      hasPaymentMethod: false,
      isProcessing: false,
    });
    expect(getProceedRuleMessageKey(rule.reasonCode)).toBe('missingPaymentMethod');

    renderWithIntl(
      <CheckoutProceedActions
        hasOutOfStockItem={false}
        proceedLabel="Pay Now"
        isProcessing={false}
        disabled
        hintId="hint"
        hintMessage="Choose a payment method first"
        onCheckout={() => {}}
        onPrefetch={() => {}}
      />,
      { locale: 'en' },
    );
    expect(screen.getByRole('button', { name: 'Pay Now' })).toHaveTextContent('Pay Now');
  });

  it('shows the out-of-stock notice', () => {
    renderWithIntl(
      <CheckoutProceedActions
        hasOutOfStockItem
        proceedLabel="Pay Now"
        isProcessing={false}
        disabled={false}
        onCheckout={() => {}}
        onPrefetch={() => {}}
      />,
      { locale: 'en' },
    );
    expect(
      screen.getByText('Some products in your cart are unavailable or out of stock.'),
    ).toBeInTheDocument();
  });

  it('renders the order summary and mobile total bar', () => {
    renderWithIntl(
      <>
        <OrderSummary
          totals={{ subtotal: 200000, discount: 0, tax: 25000, shipping: 0, total: 225000 }}
        />
        <MobileTotalBar total={225000} onShowDetails={() => {}} />
      </>,
      { locale: 'en' },
    );
    expect(screen.getByRole('heading', { name: 'Order Summary' })).toBeInTheDocument();
    expect(screen.getByText('Tax (12.5%)')).toBeInTheDocument();
    expect(screen.getByText('Payment total')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View details' })).toBeInTheDocument();
  });
});

describe('checkout step in Indonesian (default)', () => {
  it('keeps the recorded Indonesian text', () => {
    render(
      <>
        <CheckoutStepper current="address" />
        <OrderSummary
          totals={{ subtotal: 200000, discount: 0, tax: 0, shipping: 0, total: 200000 }}
        />
        <PaymentMethodSelector selectedMethod="bank_transfer" onSelect={() => {}} />
      </>,
    );
    expect(screen.getByText('Langkah 1 dari 3:')).toBeInTheDocument();
    expect(screen.getByText('Pajak')).toBeInTheDocument();
    expect(screen.getByText('Transfer Bank')).toBeInTheDocument();
    expect(screen.getByText('Transfer manual ke rekening bank')).toBeInTheDocument();
  });
});

describe('review step in English', () => {
  it('renders the header, address and payment panel', () => {
    renderWithIntl(
      <>
        <ReviewHeader orderNumber="ORD-9" />
        <ReviewAddressSection lines={['Jane Doe • 0812']} />
        <PaymentMethodPanel
          isPending={false}
          payDisabled={false}
          onPayNow={() => {}}
          onPrefetch={() => {}}
          paymentIntent={
            {
              orderId: 'order-9',
              token: 'tok-1',
              redirectUrl: 'https://pay.example/1',
            } as never
          }
          onOpenGateway={() => {}}
          onStartWatcher={() => {}}
          countdownLabel="00:10:00"
          paymentExpired={false}
          pendingTooLong
          supportLink="/account/support"
          paymentError={null}
        />
        <PaymentStatusErrorAlert
          message="failed"
          orderId="order-9"
          failedStatus="FAILED"
          onRetry={() => {}}
        />
      </>,
      { locale: 'en' },
    );

    expect(screen.getByRole('heading', { name: 'Review Order' })).toBeInTheDocument();
    expect(screen.getByText('Order ORD-9')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Shipping Address' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay Now' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue to Payment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Payment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I Have Paid' })).toBeInTheDocument();
    expect(screen.getByText(/Time left to pay:/)).toHaveTextContent('Time left to pay: 00:10:00');
    expect(screen.getByText('00:10:00')).toHaveClass('font-semibold');
    expect(screen.getByRole('link', { name: 'Contact the Help Center' })).toHaveAttribute(
      'href',
      '/account/support',
    );
    expect(screen.queryByText(/tok-1/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Details' })).toBeInTheDocument();
  });

  it('renders the payment instructions panel', () => {
    renderWithIntl(
      <PaymentInstructionsPanel
        orderId="order-9"
        instructions={
          {
            provider: 'midtrans',
            channel: 'bank_transfer',
            steps: ['Step one'],
            bank: { name: '', accountName: '', accountNumber: '123' },
          } as never
        }
      />,
      { locale: 'en' },
    );
    expect(screen.getByRole('heading', { name: 'Payment instructions' })).toBeInTheDocument();
    expect(screen.getByText('Bank Transfer')).toBeInTheDocument();
    expect(screen.getByText('Bank transfer')).toBeInTheDocument();
    expect(screen.queryByText(/bank_transfer|midtrans/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    expect(screen.getByLabelText('Proof of payment (optional)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload proof' })).toBeInTheDocument();
  });

  it.each([
    ['a card order, although the store has a bank account', 'credit_card', '123'],
    ['a transfer without account details', 'bank_transfer', ''],
  ])('explains the payment page for %s', (_case, channel, accountNumber) => {
    renderWithIntl(
      <PaymentInstructionsPanel
        orderId="order-9"
        instructions={
          { provider: 'midtrans', channel, bank: { accountNumber }, qrUrl: '' } as never
        }
      />,
      { locale: 'en' },
    );
    expect(screen.getByText(/^Continue to the payment page/)).toBeInTheDocument();
    expect(screen.queryByText(/^Use the details below/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  });

  it('maps pay-now rules to catalog keys', () => {
    const rule = getPayNowRule({ hasOrderDraft: false, hasOrderId: true });
    expect(getPayNowRuleMessageKey(rule.reasonCode)).toBe('missingOrderDraft');
    expect(getPayNowRuleMessageKey('unknown')).toBe('fallback');
  });
});
