/** Body of `POST /push/subscription`. */
export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/**
 * The notification groups the API stores. Only `order_update` decides about push messages.
 * `stock_updates` decides about the in-app messages and emails of product alerts, for a drop in price
 * too; nothing reads `promo_updates`.
 */
export const PUSH_PREFERENCE_TYPES = ['order_update', 'promo_updates', 'stock_updates'] as const;

export type PushPreferenceType = (typeof PUSH_PREFERENCE_TYPES)[number];

export interface PushPreferences {
  enabled: boolean;
  types: Record<PushPreferenceType, boolean>;
}

/**
 * Push in this browser. The preferences do not say it: `enabled` is on for a new
 * customer who never subscribed.
 */
export type PushStatus = 'unsupported' | 'denied' | 'subscribed' | 'unsubscribed';
