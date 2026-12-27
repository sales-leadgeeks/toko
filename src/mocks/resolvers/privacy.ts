import { MOCK_USER } from '../factories/user';

import { requireMockUser } from './auth';
import { sessionValue } from './session';
import type { MockRequest, MockResult } from './types';

import type { PrivacyPreferences } from '@/lib/api/services/privacy';

/** The API's own defaults (`defaultPrivacyPreferences`). */
const defaults = (): PrivacyPreferences => ({
  marketingEmails: true,
  orderUpdates: true,
  securityAlerts: true,
  profileVisibility: 'private',
  dataProcessing: true,
  analyticsTracking: true,
});

/** Privacy preferences, the data export and account deletion. */
export function resolvePrivacy(request: MockRequest): MockResult | undefined {
  const { path, method, body, sessionId } = request;
  const isPreferences = path === 'users/me/privacy' && (method === 'GET' || method === 'PUT');
  const isExport = path === 'users/me/data-export' && method === 'GET';
  const isDeletion = path === 'users/me' && method === 'DELETE';
  if (!isPreferences && !isExport && !isDeletion) return undefined;

  const user = requireMockUser(request);
  if ('error' in user) return user;
  if (isDeletion) return { status: 204 };
  if (isExport) {
    const { id, name, email } = MOCK_USER;
    return {
      data: {
        profile: { id, name, email, phone: null, createdAt: '2026-01-01T00:00:00Z' },
        orders: [],
        exportedAt: new Date().toISOString(),
      },
    };
  }

  const preferences = sessionValue('privacyPreferences', sessionId, defaults);
  if (method === 'PUT') {
    if (!['public', 'friends', 'private'].includes(body?.profileVisibility)) {
      return {
        status: 400,
        error: { code: 'BAD_REQUEST', message: 'invalid profile visibility' },
      };
    }
    Object.assign(preferences, body);
  }
  return { data: preferences };
}
