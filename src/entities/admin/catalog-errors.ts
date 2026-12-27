/**
 * Pure helpers for catalog-operation errors: map a bulk 422 back to the
 * products the items came from, and recognise the retryable 409.
 */
import type { BulkRowError } from './types';

import { ApiClientError } from '@/lib/api/apiClient';

/** The per-item errors of a 422 `VALIDATION_FAILED` bulk response, else null. */
export function bulkRowErrors(error: unknown): BulkRowError[] | null {
  if (!(error instanceof ApiClientError) || error.status !== 422) return null;
  const rows = error.details?.rows;
  if (!Array.isArray(rows)) return null;
  return rows.filter(
    (row): row is BulkRowError =>
      typeof row === 'object' &&
      row !== null &&
      Number.isInteger(row.index) &&
      typeof row.code === 'string',
  );
}

/**
 * Groups item errors by the product each request item was built from.
 * `itemProductIds[i]` is the product of request item `i` (several stock items
 * can belong to one product). Errors whose index has no product are returned
 * under `unmatched`.
 */
export function groupRowErrorsByProduct(
  rows: BulkRowError[],
  itemProductIds: readonly string[],
): { byProduct: Map<string, BulkRowError[]>; unmatched: BulkRowError[] } {
  const byProduct = new Map<string, BulkRowError[]>();
  const unmatched: BulkRowError[] = [];
  for (const row of rows) {
    const productId = itemProductIds[row.index];
    if (!productId) {
      unmatched.push(row);
      continue;
    }
    const list = byProduct.get(productId) ?? [];
    list.push(row);
    byProduct.set(productId, list);
  }
  return { byProduct, unmatched };
}

/**
 * 409 CONFLICT from a catalog write or import: a lock timeout or deadlock with
 * a concurrent change. Nothing was committed, so the same request can be retried.
 */
export function isRetryableConflict(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 409 && error.code === 'CONFLICT';
}

/**
 * Whether the change may be saved although the request failed: no answer arrived, it could not be
 * read, or a gateway gave up waiting. Repeating a relative change would then count twice.
 */
export function mayBeSaved(error: unknown): boolean {
  return !(error instanceof ApiClientError) || error.status >= 502;
}

/** The API error code and details, when the error came from the API. */
export function apiErrorInfo(
  error: unknown,
): { code: string; status: number; details: Record<string, unknown> } | null {
  if (!(error instanceof ApiClientError)) return null;
  return { code: error.code, status: error.status, details: error.details ?? {} };
}

/** Message keys under `admin.catalog.saveErrors`. */
export type CatalogSaveError = 'slugTaken' | 'skuTaken' | 'nameTaken' | 'inUse' | 'notFound';

/**
 * Why a product, category or brand could not be saved or deleted. Every 409 shares the code
 * `CONFLICT`, so the cases are told apart by the API's message.
 */
export function catalogSaveError(error: unknown): CatalogSaveError | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status === 404) return 'notFound';
  if (error.status !== 409) return null;
  if (/sku/i.test(error.message)) return 'skuTaken';
  if (/referenced/i.test(error.message)) return 'inUse';
  return /name or slug/i.test(error.message) ? 'nameTaken' : 'slugTaken';
}

/**
 * The id of a product that was created although the request failed: the API saves the product
 * first and answers 409 with its id when one of the variant SKUs is taken.
 */
export function createdProductId(error: unknown): string | null {
  if (!(error instanceof ApiClientError) || error.status !== 409) return null;
  const id: unknown = error.details?.id;
  return typeof id === 'string' ? id : null;
}
