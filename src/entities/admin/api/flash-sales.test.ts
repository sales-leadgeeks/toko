import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { adminFlashSalesApi } from './flash-sales';

import { server } from '@/mocks/server';

const BASE_URL = 'http://localhost:8080/api/v1';

const input = {
  name: 'Payday',
  slug: 'payday',
  status: 'SCHEDULED' as const,
  startsAt: '2026-11-01T00:00:00+07:00',
  endsAt: '2026-11-02T00:00:00+07:00',
  items: [],
};

describe('adminFlashSalesApi.updateFlashSale', () => {
  it('returns the full campaign from the API', async () => {
    server.use(
      http.patch(`${BASE_URL}/admin/flash-sales/fs-1`, () =>
        HttpResponse.json({ data: { id: 'fs-1', ...input } }),
      ),
    );

    await expect(adminFlashSalesApi.updateFlashSale('fs-1', input)).resolves.toMatchObject({
      id: 'fs-1',
      name: 'Payday',
    });
  });

  it('rejects a status-only response so the edit is not reported as saved', async () => {
    server.use(
      http.patch(`${BASE_URL}/admin/flash-sales/fs-1`, () =>
        HttpResponse.json({
          data: { id: 'fs-1', status: 'SCHEDULED', updatedAt: '2026-10-16T00:00:00Z' },
        }),
      ),
    );

    await expect(adminFlashSalesApi.updateFlashSale('fs-1', input)).rejects.toThrow(
      /status-only response/,
    );
  });
});

describe('adminFlashSalesApi.getFlashSales', () => {
  it('joins campaigns the API cuts across pages, whose limit counts items', async () => {
    const items = (campaign: string, from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => ({ id: `${campaign}-${from + i}` }));
    const requested: string[] = [];
    server.use(
      http.get(`${BASE_URL}/admin/flash-sales`, ({ request }) => {
        const { searchParams } = new URL(request.url);
        requested.push(searchParams.toString());
        const data =
          searchParams.get('page') === '1'
            ? [
                { id: 'a', name: 'A', items: items('a', 0, 60) },
                { id: 'b', name: 'B', items: items('b', 0, 40) },
              ]
            : [
                { id: 'b', name: 'B', items: items('b', 40, 45) },
                { id: 'c', name: 'C', items: [] },
              ];
        return HttpResponse.json({ data, pagination: { page: 1, perPage: 100, totalItems: 3 } });
      }),
    );

    const campaigns = await adminFlashSalesApi.getFlashSales();
    expect(campaigns.map(({ id, items: joined }) => [id, joined.length])).toEqual([
      ['a', 60],
      ['b', 45],
      ['c', 0],
    ]);
    expect(requested).toEqual(['page=1&limit=100', 'page=2&limit=100']);
  });
});
