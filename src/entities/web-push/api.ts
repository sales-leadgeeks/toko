import * as z from 'zod';

import { PUSH_PREFERENCE_TYPES, type PushPreferences, type PushSubscriptionInput } from './types';

import { apiClient } from '@/lib/api/apiClient';

const vapidPublicKeySchema = z.object({ publicKey: z.string() });

const pushPreferencesSchema: z.ZodType<PushPreferences> = z.object({
  enabled: z.boolean(),
  types: z.record(z.enum(PUSH_PREFERENCE_TYPES), z.boolean()),
});

export const webPushApi = {
  /** The VAPID key; the API answers 503 `PUSH_DISABLED` while push is not configured. */
  async getVapidPublicKey(): Promise<string> {
    const response = await apiClient('/push/vapid-key', {
      requiresAuth: true,
      schema: vapidPublicKeySchema,
    });
    return response.publicKey;
  },

  async subscribe(input: PushSubscriptionInput): Promise<void> {
    await apiClient('/push/subscription', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(input),
    });
  },

  /** Without an `endpoint` the API removes the subscriptions of all the user's devices. */
  async unsubscribe(endpoint?: string): Promise<void> {
    const query = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
    await apiClient(`/push/subscription${query}`, {
      method: 'DELETE',
      requiresAuth: true,
      timeoutMs: 8_000,
    });
  },

  getPreferences(): Promise<PushPreferences> {
    return apiClient('/push/preferences', { requiresAuth: true, schema: pushPreferencesSchema });
  },

  /** Always sends every field: the API resets an omitted one to its default. */
  updatePreferences(preferences: PushPreferences): Promise<PushPreferences> {
    return apiClient('/push/preferences', {
      method: 'PATCH',
      requiresAuth: true,
      body: JSON.stringify(preferences),
      schema: pushPreferencesSchema,
    });
  },

  async sendTestNotification(): Promise<void> {
    await apiClient('/push/send-test', { method: 'POST', requiresAuth: true });
  },
};
