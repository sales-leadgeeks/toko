/**
 * Main API Module Export
 *
 * This module provides a complete API integration for the Toko e-commerce platform.
 *
 * React Query hooks live in `src/entities/<domain>/` (see ADR-007); this barrel
 * exports services, utilities, constants and types only.
 *
 * @example
 * ```typescript
 * import { authApi } from '@/lib/api';
 *
 * // Use service directly
 * const user = await authApi.getCurrentUser();
 *
 * Currency/date formatting is locale-aware: see `@/shared/i18n/use-format` (components) and
 * `@/shared/i18n/format` (plain code).
 * ```
 */

// API Client
export {
  apiClient,
  setAccessToken,
  getAccessToken,
  getCsrfTokenFromCookie,
  ensureCsrfToken,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  ApiClientError,
} from './apiClient';

// Services
export {
  authApi,
  catalogApi,
  cartApi,
  ordersApi,
  addressApi,
  notificationsApi,
  promotionsApi,
  privacyApi,
  paymentApi,
} from './services';

// Types (excluding Address - use from @/entities/address/types)
export type * from './types';

// Re-export Address types from entities
export type { Address, AddressInput } from '@/entities/address/types';

// Mappers
export { mapAddressFromApi, mapAddressToApi, mapAddressUpdateToApi } from './mappers';

// Response Normalizer
export {
  normalizeResponse,
  normalizeArrayResponse,
  normalizeObjectResponse,
  extractData,
  isEnvelopedResponse,
  mapRawReviewToNormalized,
  mapRawReviewStatsToNormalized,
  mapRawFavoriteToNormalized,
  snakeToCamelCase,
  mapArraySnakeToCamel,
  NON_STANDARD_ENVELOPE_ENDPOINTS,
  type StandardEnvelope,
  type EnvelopedResponse,
  type RawReview,
  type NormalizedReview,
  type RawReviewStats,
  type NormalizedReviewStats,
  type RawFavorite,
  type NormalizedFavorite,
  type NonStandardEndpoint,
} from './responseNormalizer';
