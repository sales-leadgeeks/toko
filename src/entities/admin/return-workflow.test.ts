import { describe, expect, it } from 'vitest';

import {
  canRefundReturn,
  nextReturnStatuses,
  refundState,
  returnApiError,
} from './return-workflow';
import type { AdminReturn, AdminReturnRefund, ReturnStatus } from './types';

import { ApiClientError } from '@/lib/api/apiClient';

const refund = (patch: Partial<AdminReturnRefund>): AdminReturnRefund => ({
  id: 'rf',
  status: 'PENDING',
  amount: 1000,
  providerRef: '',
  settled: false,
  createdAt: '2026-01-01T00:00:00Z',
  attempt: 0,
  ...patch,
});
const item = (status: ReturnStatus, value: AdminReturnRefund | null = null): AdminReturn => ({
  id: 'r1',
  orderId: 'o1',
  status,
  reason: 'Rusak',
  createdAt: '2026-01-01T00:00:00Z',
  refund: value,
});

describe('return workflow', () => {
  it.each<[ReturnStatus, ReturnStatus[], boolean]>([
    ['REQUESTED', ['APPROVED', 'REJECTED'], false],
    ['APPROVED', ['RECEIVED', 'CANCELLED'], true],
    ['RECEIVED', [], true],
    ['REJECTED', ['APPROVED'], false],
    ['CANCELLED', [], false],
    ['REFUNDED', [], false],
  ])('%s', (status, next, refundable) => {
    expect(nextReturnStatuses(item(status))).toEqual(next);
    expect(canRefundReturn(item(status))).toBe(refundable);
  });

  it('reads the refund: only `settled` means finished', () => {
    expect(refundState(item('APPROVED'))).toBe('none');
    expect(refundState(item('APPROVED', refund({})))).toBe('unfinished');
    expect(refundState(item('APPROVED', refund({ status: 'SUCCEEDED' })))).toBe('unfinished');
    expect(refundState(item('APPROVED', refund({ status: 'FAILED' })))).toBe('failed');
    expect(refundState(item('REFUNDED', refund({ status: 'SUCCEEDED', settled: true })))).toBe(
      'done',
    );
    // The API refuses status changes while a refund is unfinished.
    expect(nextReturnStatuses(item('APPROVED', refund({})))).toEqual([]);
    expect(canRefundReturn(item('APPROVED', refund({ status: 'FAILED' })))).toBe(true);
  });

  it.each([
    [409, 'REFUND_IN_PROGRESS', undefined, 'inProgress'],
    [409, 'RETURN_REFUND_PENDING', undefined, 'inProgress'],
    [409, 'IDEMPOTENT_REPLAY', undefined, 'inProgress'],
    [409, 'SOMETHING_NEW', undefined, 'inProgress'],
    [409, 'REFUND_ALREADY_ISSUED', undefined, 'alreadyRefunded'],
    [409, 'PAYMENT_NOT_REFUNDABLE', undefined, 'notRefundable'],
    [502, 'REFUND_FAILED', { retryable: false }, 'gatewayRejected'],
    [502, 'REFUND_FAILED', { retryable: true }, 'gatewayUnknown'],
    [500, 'REFUND_RECORD_FAILED', undefined, 'recordFailed'],
    [404, 'NOT_FOUND', undefined, 'notFound'],
    [500, 'INTERNAL', undefined, null],
  ])('%s %s %o means %s', (status, code, details, expected) => {
    expect(returnApiError(new ApiClientError('raw', code, status, details))).toBe(expected);
  });

  it('does not reopen a rejected return beside a newer one of the same order', () => {
    const rejected = item('REJECTED');
    const newer = { ...item('REQUESTED'), id: 'r2' };
    expect(nextReturnStatuses(rejected, [rejected, newer])).toEqual([]);
    expect(nextReturnStatuses(rejected, [rejected, { ...newer, orderId: 'o2' }])).toEqual([
      'APPROVED',
    ]);
  });
});
