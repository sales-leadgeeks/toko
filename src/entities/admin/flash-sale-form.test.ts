import { describe, expect, it } from 'vitest';

import {
  EMPTY_FLASH_SALE_FORM,
  flashSaleApiError,
  flashSaleFormToInput,
  flashSaleState,
  validateFlashSaleForm,
  type FlashSaleForm,
  type FlashSaleItemForm,
} from './flash-sale-form';

import { ApiClientError } from '@/lib/api/apiClient';

const NOW = new Date('2026-11-30T10:00:00Z');

const item = (patch: Partial<FlashSaleItemForm> = {}): FlashSaleItemForm => ({
  productId: 'p1',
  title: 'Kaos',
  originalPrice: 100_000,
  soldCount: 0,
  salePrice: '80000',
  stockLimit: '',
  ...patch,
});

const form = (patch: Partial<FlashSaleForm> = {}): FlashSaleForm => ({
  ...EMPTY_FLASH_SALE_FORM,
  name: 'Gajian',
  slug: 'gajian',
  startsAt: '2026-11-30T23:00',
  endsAt: '2026-12-01T01:00',
  items: [item()],
  ...patch,
});

describe('validateFlashSaleForm', () => {
  it('accepts a campaign across midnight at the end of a month', () => {
    expect(validateFlashSaleForm(form(), NOW)).toEqual({});
    expect(flashSaleFormToInput(form())).toMatchObject({
      startsAt: '2026-11-30T16:00:00.000Z',
      endsAt: '2026-11-30T18:00:00.000Z',
      items: [{ productId: 'p1', salePrice: 80_000, stockLimit: null }],
    });
  });

  it('names the wrong fields', () => {
    expect(validateFlashSaleForm(EMPTY_FLASH_SALE_FORM, NOW)).toEqual({
      name: 'nameRequired',
      startsAt: 'startRequired',
      endsAt: 'endRequired',
      items: 'productRequired',
    });
    expect(validateFlashSaleForm(form({ endsAt: '2026-11-30T23:00' }), NOW).endsAt).toBe(
      'endBeforeStart',
    );
  });

  it('refuses an end that has passed only for a campaign that would be offered', () => {
    const past = { startsAt: '2026-11-29T08:00', endsAt: '2026-11-30T16:59' };
    expect(validateFlashSaleForm(form({ ...past, status: 'SCHEDULED' }), NOW).endsAt).toBe(
      'endInPast',
    );
    expect(validateFlashSaleForm(form({ ...past, status: 'ENDED' }), NOW)).toEqual({});
  });

  it('checks each item against its price and sales', () => {
    const items = [
      item({ salePrice: '' }),
      item({ salePrice: '100000' }),
      item({ stockLimit: '0' }),
      item({ soldCount: 4, stockLimit: '3' }),
      item({ soldCount: 4, stockLimit: '4' }),
    ];
    expect(validateFlashSaleForm(form({ items }), NOW).itemFields).toEqual({
      0: { salePrice: 'salePrice' },
      1: { salePrice: 'salePriceTooHigh' },
      2: { stockLimit: 'stockLimit' },
      3: { stockLimit: 'stockBelowSold' },
    });
  });
});

describe('flashSaleState', () => {
  const window = { startsAt: '2026-11-30T09:00:00Z', endsAt: '2026-11-30T11:00:00Z' };
  it.each([
    [{ status: 'DRAFT', ...window }, 'draft'],
    [{ status: 'SCHEDULED', ...window }, 'live'],
    [{ status: 'ACTIVE', ...window }, 'live'],
    [{ status: 'ACTIVE', ...window, startsAt: '2026-11-30T10:30:00Z' }, 'upcoming'],
    [{ status: 'ACTIVE', ...window, endsAt: '2026-11-30T10:00:00Z' }, 'ended'],
    [{ status: 'ENDED', ...window }, 'ended'],
  ] as const)('%o is %s', (sale, state) => {
    expect(flashSaleState(sale, NOW)).toBe(state);
  });
});

describe('flashSaleApiError', () => {
  it.each([
    [409, 'campaign slug already exists', undefined, 'slugTaken'],
    [409, 'item has sales and cannot be removed', undefined, 'itemHasSales'],
    [409, 'campaign is busy, retry', undefined, 'busy'],
    [400, 'salePrice must be lower than the product price', undefined, 'salePriceTooHigh'],
    [400, 'endsAt must be in the future', { field: 'endsAt' }, 'endInPast'],
    [400, 'item productId is invalid', undefined, 'productMissing'],
    [404, 'campaign not found', undefined, 'notFound'],
    [500, 'failed', undefined, null],
  ])('%s %s', (status, message, details, expected) => {
    expect(flashSaleApiError(new ApiClientError(message, 'X', status, details))).toBe(expected);
  });
});
