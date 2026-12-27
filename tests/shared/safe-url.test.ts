import { describe, expect, it } from 'vitest';

import { PaymentIntentSchema } from '@/entities/payment/schemas';
import { safeHttpUrl } from '@/shared/lib/safe-url';

describe('safeHttpUrl', () => {
  it.each(['https://pay.example/x', 'http://localhost:3000/pay', '/checkout/review'])(
    'keeps %s',
    (url) => expect(safeHttpUrl(url)).toBe(url),
  );

  it.each([
    'javascript:alert(1)',
    ' JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,x',
    'http://',
    '',
    null,
    undefined,
  ])('drops %j', (url) => expect(safeHttpUrl(url)).toBeUndefined());
});

it('keeps a script URL out of a payment link', () => {
  const intent = { provider: 'midtrans', token: 't', redirectUrl: 'javascript:alert(1)' };
  expect(PaymentIntentSchema.parse(intent).redirectUrl).toBeUndefined();
});
