/** Filters and display text of the audit log page. */
import { datetimeLocalToIso } from './datetime-local';
import { addDays } from './report-range';
import type { AuditLog } from './types';

export const AUDIT_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE', 'GET'] as const;
export type AuditMethod = (typeof AUDIT_METHODS)[number];

export interface AuditLogFilters {
  text: string;
  method?: AuditMethod;
  userId?: string;
  /** Inclusive WIB calendar days, `YYYY-MM-DD`. */
  from: string;
  to: string;
}

/**
 * The API matches `action` with ILIKE. Most actions read `PATCH /api/v1/admin/...`, so a method
 * narrows the match by leading it, with `%` as "anything in between".
 */
export function auditLogQuery(filters: AuditLogFilters) {
  const text = filters.text.trim();
  const end = datetimeLocalToIso(`${filters.to}T00:00`)
    ? datetimeLocalToIso(`${addDays(filters.to, 1)}T00:00`)
    : '';
  return {
    action: filters.method ? `${filters.method} %${text}` : text || undefined,
    userId: filters.userId,
    startDate: datetimeLocalToIso(`${filters.from}T00:00`) || undefined,
    // `endDate` is inclusive: stop just before the next WIB day starts.
    endDate: end ? new Date(Date.parse(end) - 1).toISOString() : undefined,
  };
}

const UUID = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi;

/** `PATCH /api/v1/admin/orders/17d4…/status` as `/admin/orders/#17D45211/status`. */
export function auditActionText(log: Pick<AuditLog, 'action' | 'method'>): string {
  return log.action
    .replace(new RegExp(`^${log.method}\\s+`), '')
    .replace(/^\/api\/v1/, '')
    .replace(UUID, (id) => `#${id.slice(0, 8).toUpperCase()}`);
}
