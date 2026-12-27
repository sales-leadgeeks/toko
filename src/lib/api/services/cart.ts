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

export const cartApi = {
  /**
   * Create a new cart (for guest users)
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
   * Merge guest cart to user cart after login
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
