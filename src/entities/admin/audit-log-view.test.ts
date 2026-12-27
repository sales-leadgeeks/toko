import { describe, expect, it } from 'vitest';

import { auditActionText, auditLogQuery } from './audit-log-view';

describe('auditLogQuery', () => {
  it('sends every filter, with whole WIB days', () => {
    expect(
      auditLogQuery({
        text: ' orders ',
        method: 'PATCH',
        userId: 'u1',
        from: '2026-11-30',
        to: '2026-11-30',
      }),
    ).toEqual({
      action: 'PATCH %orders',
      userId: 'u1',
      startDate: '2026-11-29T17:00:00.000Z',
      endDate: '2026-11-30T16:59:59.999Z',
    });
    expect(auditLogQuery({ text: '', from: '', to: '' })).toEqual({
      action: undefined,
      userId: undefined,
      startDate: undefined,
      endDate: undefined,
    });
  });
});

describe('auditActionText', () => {
  it('drops the repeated method and API prefix and shortens ids', () => {
    expect(
      auditActionText({
        method: 'PATCH',
        action: 'PATCH /api/v1/admin/orders/17d45211-6b03-4918-965e-4bb1ada96128/status',
      }),
    ).toBe('/admin/orders/#17D45211/status');
    expect(auditActionText({ method: 'POST', action: 'payment.mark_refunded' })).toBe(
      'payment.mark_refunded',
    );
  });
});
