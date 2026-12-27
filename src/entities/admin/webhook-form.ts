/** Webhook event topics, form state and validation. */
import type { AdminWebhookEndpoint, AdminWebhookEndpointInput } from './types';

/**
 * Every topic the API delivers to webhooks (`internal/events/topics.go`), in the order shown. The
 * message key under `admin.webhooks.topics` is the topic with `.` replaced by `_`.
 */
export const WEBHOOK_TOPICS = [
  'order.created',
  'order.paid',
  'order.canceled',
  'payment.failed',
  'payment.expired',
  'payment.late',
  'payment.proof_unreviewed',
  'shipment.shipped',
  'shipment.out_for_delivery',
  'shipment.delivered',
  'product.price_changed',
  'product.stock_changed',
  'product.status_changed',
] as const;

export interface WebhookForm {
  name: string;
  url: string;
  secret: string;
  active: boolean;
  topics: string[];
}

export const EMPTY_WEBHOOK_FORM: WebhookForm = {
  name: '',
  url: '',
  secret: '',
  active: true,
  topics: [],
};

export function endpointToForm(endpoint: AdminWebhookEndpoint): WebhookForm {
  return {
    name: endpoint.name,
    url: endpoint.url,
    secret: endpoint.secret,
    active: endpoint.active,
    topics: endpoint.topics ?? [],
  };
}

/** Message keys under `admin.webhooks.errors`. */
export type WebhookFieldError = 'nameRequired' | 'urlInvalid' | 'secretRequired' | 'topicRequired';
export type WebhookFormErrors = Partial<
  Record<'name' | 'url' | 'secret' | 'topics', WebhookFieldError>
>;

/** https anywhere, http only to the same machine: the rule of `validateURL` in the API. */
export function isWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function validateWebhookForm(form: WebhookForm): WebhookFormErrors {
  const errors: WebhookFormErrors = {};
  if (!form.name.trim()) errors.name = 'nameRequired';
  if (!isWebhookUrl(form.url)) errors.url = 'urlInvalid';
  if (!form.secret.trim()) errors.secret = 'secretRequired';
  if (form.topics.length === 0) errors.topics = 'topicRequired';
  return errors;
}

export function webhookFormToInput(form: WebhookForm): AdminWebhookEndpointInput {
  return {
    name: form.name.trim(),
    url: form.url.trim(),
    secret: form.secret.trim(),
    active: form.active,
    topics: form.topics,
  };
}

/** `delivery_status` values of the API. */
export const DELIVERY_STATUSES = ['PENDING', 'DELIVERING', 'DELIVERED', 'FAILED', 'DLQ'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export function isDeliveryStatus(value: string): value is DeliveryStatus {
  return (DELIVERY_STATUSES as readonly string[]).includes(value);
}

/** A delivery that is still on its way must not be sent a second time. */
export function canReplayDelivery(status: string): boolean {
  return status !== 'PENDING' && status !== 'DELIVERING';
}
