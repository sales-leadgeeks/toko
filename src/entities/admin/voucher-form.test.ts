import { describe, expect, it } from 'vitest';

import type { AdminVoucher } from './types';
import {
  EMPTY_VOUCHER_FORM,
  validateVoucherForm,
  voucherApiError,
  voucherFormToInput,
  voucherToForm,
  type VoucherForm,
} from './voucher-form';

import { ApiClientError } from '@/lib/api/apiClient';

const form = (patch: Partial<VoucherForm> = {}): VoucherForm => ({
  ...EMPTY_VOUCHER_FORM,
  code: 'HEMAT',
  amount: '10',
  ...patch,
});

describe('validateVoucherForm', () => {
  it.each([
    ['0.01', undefined, 1],
    ['0,01', undefined, 1],
    ['12,5', undefined, 1250],
    ['12.34', undefined, 1234],
    ['100', undefined, 10_000],
    ['0', 'percentRange', null],
    ['0.001', 'percentDecimals', null],
    ['12.345', 'percentDecimals', null],
    ['100.01', 'percentRange', null],
    ['-5', 'percentRange', null],
    ['', 'percentRange', null],
    ['abc', 'percentRange', null],
  ])('percentage "%s": %s', (amount, error, bps) => {
    const values = form({ amount });
    expect(validateVoucherForm(values).amount).toBe(error);
    if (bps !== null) expect(voucherFormToInput(values).percentBps).toBe(bps);
  });

  it.each([
    ['1', undefined],
    ['50000', undefined],
    ['0', 'amountPositive'],
    ['1.500', 'amountPositive'],
    ['', 'amountPositive'],
  ])('fixed amount "%s": %s', (amount, error) => {
    expect(validateVoucherForm(form({ kind: 'fixed_amount', amount })).amount).toBe(error);
  });

  it('checks code, limits, minimum spend and priority', () => {
    expect(validateVoucherForm(form())).toEqual({});
    expect(
      validateVoucherForm(
        form({
          code: 'DISKON 50%',
          minSpend: '-1',
          usageLimit: '0',
          perUserLimit: '1.5',
          priority: '',
        }),
      ),
    ).toEqual({
      code: 'codeFormat',
      minSpend: 'minSpend',
      usageLimit: 'limit',
      perUserLimit: 'limit',
      priority: 'priority',
    });
    expect(validateVoucherForm(form({ code: '  ' })).code).toBe('codeRequired');
    expect(validateVoucherForm(form({ usageLimit: '2147483648' })).usageLimit).toBe('limit');
    // A code the API already holds cannot be edited, so its spelling is not judged again.
    expect(validateVoucherForm(form({ code: 'LAMA 1' }), { editing: true }).code).toBeUndefined();
  });

  it('needs the end after the start', () => {
    expect(
      validateVoucherForm(form({ validFrom: '2026-12-01T00:00', validTo: '2026-11-30T23:59' })),
    ).toEqual({ validTo: 'endBeforeStart' });
    expect(validateVoucherForm(form({ validFrom: '2026-02-30T00:00' }))).toEqual({
      validFrom: 'dateInvalid',
    });
  });
});

describe('voucherFormToInput', () => {
  const voucher: AdminVoucher = {
    id: 'v1',
    code: 'Kategori-1',
    kind: 'percent',
    value: 0,
    percentBps: 1250,
    minSpend: 0,
    usageLimit: 5,
    usedCount: 1,
    perUserLimit: null,
    validFrom: null,
    validTo: '2026-11-30T17:00:00Z',
    combinable: true,
    priority: 7,
    productIds: ['p1'],
    categoryIds: ['c1', 'c2'],
    brandIds: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  it('keeps what the form does not show, because the API replaces the whole voucher', () => {
    const input = voucherFormToInput({ ...voucherToForm(voucher), usageLimit: '9' }, voucher);
    expect(input).toEqual({
      code: 'Kategori-1',
      kind: 'percent',
      value: 0,
      percentBps: 1250,
      minSpend: 0,
      usageLimit: 9,
      perUserLimit: null,
      validFrom: null,
      validTo: '2026-11-30T17:00:00.000Z',
      combinable: true,
      priority: 7,
      productIds: ['p1'],
      categoryIds: ['c1', 'c2'],
      brandIds: [],
    });
  });

  it('sends a fixed amount as value without basis points', () => {
    expect(voucherFormToInput(form({ kind: 'fixed_amount', amount: '25000' }))).toMatchObject({
      code: 'HEMAT',
      value: 25000,
      percentBps: null,
      priority: 100,
    });
  });
});

describe('voucherApiError', () => {
  const error = (status: number, code: string) => new ApiClientError('raw', code, status);

  it('names what the API refused', () => {
    expect(voucherApiError(error(409, 'CONFLICT'), 'create')).toBe('codeTaken');
    expect(voucherApiError(error(400, 'VOUCHER_CODE_EXISTS'), 'create')).toBe('codeTaken');
    expect(voucherApiError(error(409, 'CONFLICT'), 'delete')).toBe('inUse');
    expect(voucherApiError(error(404, 'NOT_FOUND'), 'update')).toBe('notFound');
    expect(voucherApiError(error(400, 'BAD_REQUEST'), 'update')).toBe('invalid');
    expect(voucherApiError(error(422, 'VOUCHER_INVALID'), 'update')).toBe('invalid');
    expect(voucherApiError(error(500, 'INTERNAL'), 'update')).toBeNull();
    expect(voucherApiError(new Error('x'), 'update')).toBeNull();
  });
});
