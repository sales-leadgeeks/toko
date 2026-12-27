import type { PaymentMethod } from './types';

const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'bank_transfer',
  'virtual_account',
  'credit_card',
  'ewallet_gopay',
  'ewallet_ovo',
  'ewallet_dana',
];

/** Whether `value` is a payment method the UI has a label for (`checkout.paymentMethods.*`). */
export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly unknown[]).includes(value);
}
