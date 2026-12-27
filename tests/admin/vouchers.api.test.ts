import { afterEach, describe, expect, it, vi } from 'vitest';

import { adminVouchersApi } from '@/entities/admin/api/vouchers';
import type { AdminVoucherInput } from '@/entities/admin/types';

const input = { code: 'x', kind: 'percent' } as AdminVoucherInput;

/** The path the API's router gets, decoded once as Go does. */
async function requestedCode(code: string, send: () => Promise<void>) {
  const fetch = vi.fn(async (_url: string) => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  await send();
  const url = new URL(fetch.mock.calls.at(-1)![0]);
  expect(url.search + url.hash, code).toBe('');
  return url.pathname.split('/admin/vouchers/')[1];
}

describe('voucher requests', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(['HEMAT10', 'A?B', 'A#B', 'HEMAT 10%', 'B&W', 'A+B'])(
    'address the voucher %s and no other',
    async (code) => {
      const updated = await requestedCode(code, () => adminVouchersApi.updateVoucher(code, input));
      const deleted = await requestedCode(code, () => adminVouchersApi.deleteVoucher(code));
      expect(decodeURIComponent(updated)).toBe(code);
      expect(deleted).toBe(updated);
    },
  );

  it('leaves characters alone that the router does not decode', async () => {
    expect(await requestedCode('B&W', () => adminVouchersApi.deleteVoucher('B&W'))).toBe('B&W');
  });
});
