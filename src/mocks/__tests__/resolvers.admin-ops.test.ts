import { afterEach, describe, expect, it } from 'vitest';

import { MOCK_ADMIN_TOKEN } from '../fixtures';
import { resetMockState } from '../resolvers/session';
import { handleMockRequest } from '../route';

// Responses are untyped JSON, as over HTTP.
type Json = any;

function admin(method: string, path: string, body: unknown = null): Json {
  const [pathname, query = ''] = path.split('?');
  return handleMockRequest(pathname, method, body, 'ops', new URLSearchParams(query), {
    headers: new Headers({ authorization: `Bearer ${MOCK_ADMIN_TOKEN}` }),
  });
}

afterEach(() => resetMockState());

describe('admin operations resolver', () => {
  it('replaces a voucher as a whole, like PUT in the API', () => {
    const input = { code: 'BARU', kind: 'percent', percentBps: 1250, categoryIds: ['c1'] };
    expect(admin('POST', 'admin/vouchers', input).status).toBe(201);
    expect(admin('POST', 'admin/vouchers', input).error.code).toBe('CONFLICT');
    admin('PUT', 'admin/vouchers/BARU', { code: 'BARU', kind: 'percent', percentBps: 500 });
    expect(admin('GET', 'admin/vouchers?search=baru').data[0]).toMatchObject({
      percentBps: 500,
      categoryIds: [],
    });
    expect(admin('DELETE', 'admin/vouchers/BARU')).toEqual({ status: 204 });
    expect(admin('DELETE', 'admin/vouchers/BARU').status).toBe(404);
  });

  it('refuses taxonomy names that are taken and unlinks products on delete', () => {
    const [first, second] = admin('GET', 'admin/categories').data;
    expect(admin('PATCH', `admin/categories/${first.id}`, { name: second.name }).error.code).toBe(
      'CONFLICT',
    );
    const used = admin('GET', 'admin/categories').data.find((c: Json) => c.productCount > 0);
    expect(admin('DELETE', `admin/categories/${used.id}`)).toEqual({ status: 204 });
    const products = admin('GET', 'admin/products?limit=100').data;
    expect(products.some((p: Json) => p.categoryId === used.id)).toBe(false);
  });

  it('applies the flash-sale price, date and sales rules', () => {
    const [product] = admin('GET', 'admin/products').data;
    const input = {
      name: 'Gajian',
      slug: 'gajian',
      status: 'SCHEDULED',
      startsAt: '2035-01-01T00:00:00Z',
      endsAt: '2035-01-02T00:00:00Z',
      items: [{ productId: product.id, salePrice: product.price }],
    };
    expect(admin('POST', 'admin/flash-sales', input).error.details.field).toBe('salePrice');
    input.items[0].salePrice = 1;
    expect(admin('POST', 'admin/flash-sales', input).status).toBe(201);
    expect(admin('POST', 'admin/flash-sales', input).error.message).toMatch(/slug already exists/);
    const seeded = admin('GET', 'admin/flash-sales').data.at(-1);
    expect(
      admin('PATCH', `admin/flash-sales/${seeded.id}`, { items: input.items }).error.message,
    ).toMatch(/has sales/);
  });

  it('refunds a return only after approval, and once', () => {
    const [item] = admin('GET', 'admin/returns').data;
    const refund = `admin/returns/${item.id}/refund`;
    expect(admin('POST', refund, {}).error.code).toBe('REFUND_NOT_ALLOWED');
    admin('PATCH', `admin/returns/${item.id}`, { status: 'APPROVED' });
    expect(admin('POST', refund, { amount: 10 ** 12 }).error.code).toBe(
      'REFUND_EXCEEDS_REFUNDABLE',
    );
    expect(admin('POST', refund, {}).data.status).toBe('SUCCEEDED');
    expect(admin('POST', refund, {}).error.code).toBe('REFUND_ALREADY_ISSUED');
  });

  it('waits for the customer after a staff reply', () => {
    const [ticket] = admin('GET', 'admin/support/tickets').data;
    admin('POST', `admin/support/tickets/${ticket.id}/messages`, { message: 'Halo' });
    expect(admin('GET', 'admin/support/tickets').data[0].status).toBe('PENDING_CUSTOMER');
  });

  it('answers empty pages of limit/offset lists with null, like Go', () => {
    expect(admin('GET', 'admin/webhook-deliveries?status=PENDING')).toEqual({
      data: null,
      total: 0,
    });
    expect(admin('GET', 'admin/webhook-deliveries?status=SUCCESS').status).toBe(500);
    const [entry] = admin('GET', 'admin/queue/dlq').data;
    expect(admin('POST', 'admin/queue/dlq/replay', { ids: [entry.id, 'x'] })).toEqual({
      replayed: [entry.id],
      failed: { x: 'no rows in result set' },
    });
  });

  it('matches audit actions with ILIKE wildcards', () => {
    const { data } = admin(
      'GET',
      `admin/audit-logs?${new URLSearchParams({ action: 'PATCH %orders' })}`,
    );
    expect(data.length).toBeGreaterThan(0);
    expect(data.every((log: Json) => log.method === 'PATCH')).toBe(true);
  });
});
