/** What staff may do with a return and its refund, and what the API's refusals mean. */
import type { AdminReturn, ReturnStatus } from './types';

import { ApiClientError } from '@/lib/api/apiClient';
import { isIdempotentReplay } from '@/shared/lib/idempotency';

/**
 * The next sensible steps. The API accepts any of the four settable statuses until the return is
 * refunded; offering them all invites mistakes such as "received" on a request nobody approved.
 */
const NEXT_STATUSES: Record<ReturnStatus, ReturnStatus[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['RECEIVED', 'CANCELLED'],
  RECEIVED: [],
  // A mistaken rejection can be put right.
  REJECTED: ['APPROVED'],
  CANCELLED: [],
  REFUNDED: [],
};

export type RefundState = 'none' | 'unfinished' | 'failed' | 'done';

/**
 * `unfinished` means the gateway may already have the refund but it is not settled here. The API
 * then refuses status changes until the refund is sent again, which completes the same refund.
 */
export function refundState(item: AdminReturn): RefundState {
  if (item.status === 'REFUNDED' || item.refund?.settled) return 'done';
  if (!item.refund) return 'none';
  return item.refund.status === 'FAILED' ? 'failed' : 'unfinished';
}

const OPEN_STATUSES: ReadonlySet<ReturnStatus> = new Set(['REQUESTED', 'APPROVED', 'RECEIVED']);

export function nextReturnStatuses(item: AdminReturn, all: AdminReturn[] = []): ReturnStatus[] {
  if (refundState(item) === 'unfinished') return [];
  // An order has one open return at most, so a rejected one cannot be reopened beside a newer one.
  const hasOther = all.some(
    ({ id, orderId, status }) =>
      id !== item.id && orderId === item.orderId && OPEN_STATUSES.has(status),
  );
  if (item.status === 'REJECTED' && hasOther) return [];
  return NEXT_STATUSES[item.status] ?? [];
}

export function canRefundReturn(item: AdminReturn): boolean {
  const state = refundState(item);
  if (state === 'done') return false;
  return state === 'unfinished' || item.status === 'APPROVED' || item.status === 'RECEIVED';
}

/** Message keys under `admin.returns.apiErrors`. */
export type ReturnApiError =
  | 'statusChanged'
  | 'inProgress'
  | 'alreadyRefunded'
  | 'notAllowed'
  | 'notRefundable'
  | 'unsupported'
  | 'exceeds'
  | 'gatewayRejected'
  | 'gatewayUnknown'
  | 'recordFailed'
  | 'notFound';

const BY_CODE: Record<string, ReturnApiError> = {
  REFUND_IN_PROGRESS: 'inProgress',
  RETURN_REFUND_PENDING: 'inProgress',
  REFUND_ALREADY_ISSUED: 'alreadyRefunded',
  REFUND_NOT_ALLOWED: 'notAllowed',
  PAYMENT_NOT_REFUNDABLE: 'notRefundable',
  REFUND_UNSUPPORTED: 'unsupported',
  REFUND_EXCEEDS_REFUNDABLE: 'exceeds',
  REFUND_RECORD_FAILED: 'recordFailed',
  RETURN_STATUS_CHANGED: 'statusChanged',
};

export function returnApiError(error: unknown): ReturnApiError | null {
  if (!(error instanceof ApiClientError)) return null;
  if (isIdempotentReplay(error)) return 'inProgress';
  if (error.code === 'REFUND_FAILED') {
    // Not retryable means the gateway refused it for good; otherwise its outcome is unknown.
    return error.details?.retryable === false ? 'gatewayRejected' : 'gatewayUnknown';
  }
  const known = BY_CODE[error.code];
  if (known) return known;
  if (error.status === 404) return 'notFound';
  return error.status === 409 ? 'inProgress' : null;
}

/** `details.refundable` of `REFUND_EXCEEDS_REFUNDABLE`: the most that can still be sent back. */
export function refundableAmount(error: unknown): number | null {
  if (!(error instanceof ApiClientError)) return null;
  const amount: unknown = error.details?.refundable;
  return typeof amount === 'number' ? amount : null;
}
