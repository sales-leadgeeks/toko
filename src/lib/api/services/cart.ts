/**
 * Cart API Service
 */
import { apiClient } from '../apiClient';
import type {
  ApiResponse,
  Cart,
  CreateCartRequest,
  CreateCartResponse,
  AddCartItemRequest,
  UpdateCartItemRequest,
  ApplyVoucherRequest,
  ApplyVoucherResponse,
  MergeCartRequest,
  MergeCartResponse,
  ShippingQuoteRequest,
  ShippingRate,
  TaxQuoteResponse,
} from '../types';

/** Adding an item can wait for this, so it is shorter than the default. */
const CLEANUP_TIMEOUT_MS = 8_000;

export const cartApi = {
  /**
   * Create a new cart. It belongs to nobody, whoever asks; see `mergeCart`.
   */
  async createCart(data?: CreateCartRequest): Promise<CreateCartResponse> {
    const response = await apiClient<ApiResponse<CreateCartResponse>>('/carts', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
    return response.data;
  },

  /**
   * Get cart by ID
   */
  async getCart(cartId: string): Promise<Cart> {
    const response = await apiClient<ApiResponse<Cart>>(`/carts/${cartId}`, {
      method: 'GET',
    });
    return response.data;
  },

  /**
   * Removes a line of a finished cart. Goes on when the page is left, for example for the payment
   * page; removing a line that is already gone succeeds too.
   */
  async removeItem(cartId: string, itemId: string): Promise<void> {
    await apiClient(`/carts/${cartId}/items/${itemId}`, {
      method: 'DELETE',
      requiresAuth: true,
      keepalive: true,
      timeoutMs: CLEANUP_TIMEOUT_MS,
    });
  },

  /** Takes the voucher off a finished cart; also when it has none. */
  async removeVoucher(cartId: string): Promise<void> {
    await apiClient(`/carts/${cartId}/voucher`, {
      method: 'DELETE',
      requiresAuth: true,
      keepalive: true,
      timeoutMs: CLEANUP_TIMEOUT_MS,
    });
  },

  /**
   * Merges a cart into the account's cart and returns the latter. The API takes the larger
   * quantity of a product in both, drops the voucher of the merged cart and expires it, so the
   * account's own cart must never be passed.
   */
  async mergeCart(data: MergeCartRequest): Promise<MergeCartResponse> {
    const response = await apiClient<ApiResponse<MergeCartResponse>>('/carts/merge', {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return response.data;
  },

  /**
   * Get active cart (implicit)
   */
  async getActiveCart(): Promise<Cart> {
    const response = await apiClient<ApiResponse<Cart>>('/carts', {
      method: 'GET',
      requiresAuth: true,
    });
    return response.data;
  },
};
