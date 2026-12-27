import { describe, expect, it } from 'vitest';

import {
  EMPTY_WEBHOOK_FORM,
  canReplayDelivery,
  isWebhookUrl,
  validateWebhookForm,
  webhookFormToInput,
} from './webhook-form';

describe('webhook form', () => {
  it.each([
    ['https://example.com/hook', true],
    ['http://localhost:9000/hook', true],
    ['http://example.com/hook', false],
    ['ftp://example.com', false],
    ['example.com', false],
    ['', false],
  ])('%s: %s', (url, valid) => expect(isWebhookUrl(url)).toBe(valid));

  it('names every missing field and trims what is sent', () => {
    expect(validateWebhookForm(EMPTY_WEBHOOK_FORM)).toEqual({
      name: 'nameRequired',
      url: 'urlInvalid',
      secret: 'secretRequired',
      topics: 'topicRequired',
    });
    const form = {
      name: ' Gudang ',
      url: ' https://example.com ',
      secret: ' s ',
      active: false,
      topics: ['order.paid'],
    };
    expect(validateWebhookForm(form)).toEqual({});
    expect(webhookFormToInput(form)).toEqual({
      name: 'Gudang',
      url: 'https://example.com',
      secret: 's',
      active: false,
      topics: ['order.paid'],
    });
  });

  it('does not resend a delivery that is under way', () => {
    expect(['PENDING', 'DELIVERING', 'DELIVERED', 'FAILED', 'DLQ'].map(canReplayDelivery)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
  });
});
