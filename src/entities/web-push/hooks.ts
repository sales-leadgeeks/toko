import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { webPushApi } from './api';
import { getServiceWorkerRegistration } from './registration';
import type { PushPreferences, PushStatus, PushSubscriptionInput } from './types';

import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { captureSentryException } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

export const webPushKeys = {
  all: ['web-push'] as const,
  vapidKey: () => [...webPushKeys.all, 'vapid-key'] as const,
  preferences: () => [...webPushKeys.all, 'preferences'] as const,
  status: () => [...webPushKeys.all, 'status'] as const,
};

class PushPermissionError extends Error {}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function readPushStatus(): Promise<PushStatus> {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  // Not `getServiceWorkerRegistration`: without a worker there is no subscription to wait for.
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? 'subscribed' : 'unsubscribed';
}

function useIsSignedIn() {
  return useOptionalAuth()?.isAuthenticated ?? false;
}

export function usePushPreferencesQuery() {
  return useQuery({
    queryKey: webPushKeys.preferences(),
    queryFn: webPushApi.getPreferences,
    enabled: useIsSignedIn(),
  });
}

/**
 * Push for this browser. `isAvailable` is true once the server has push set up
 * and the browser supports it; without it there is nothing to offer.
 */
export function usePushSubscription() {
  const t = useTranslations('account.push.toast');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isSignedIn = useIsSignedIn();

  const statusQuery = useQuery({
    queryKey: webPushKeys.status(),
    queryFn: readPushStatus,
    enabled: isSignedIn,
  });
  const vapidKeyQuery = useQuery({
    queryKey: webPushKeys.vapidKey(),
    queryFn: webPushApi.getVapidPublicKey,
    enabled: isSignedIn,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

  const subscribe = useMutation({
    mutationFn: async () => {
      if ((await Notification.requestPermission()) !== 'granted') {
        throw new PushPermissionError();
      }
      const registration = await getServiceWorkerRegistration();
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidKeyQuery.data!,
        }));
      try {
        await webPushApi.subscribe(toSubscriptionInput(subscription));
      } catch (error) {
        // Without the server's copy this browser would look subscribed but never be notified.
        await subscription.unsubscribe();
        throw error;
      }
    },
    onSuccess: () => {
      capturePosthogEvent('push_subscribe', { success: true });
      toast({ id: 'push-subscribe', title: t('subscribed'), variant: 'success' });
    },
    onError: (error) => {
      const isDenied = error instanceof PushPermissionError;
      if (!isDenied) {
        captureSentryException(error, { tags: { feature: 'web-push', action: 'subscribe' } });
      }
      toast({
        id: 'push-subscribe',
        title: t('subscribeFailed'),
        description: isDenied ? t('permissionDenied') : normalizeError(error),
        variant: 'destructive',
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: webPushKeys.status() }),
  });

  const unsubscribe = useMutation({
    mutationFn: async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) return;
      await webPushApi.unsubscribe(subscription.endpoint);
      await subscription.unsubscribe();
    },
    onSuccess: () => {
      capturePosthogEvent('push_unsubscribe', { success: true });
      toast({ id: 'push-unsubscribe', title: t('unsubscribed'), variant: 'success' });
    },
    onError: (error) => {
      captureSentryException(error, { tags: { feature: 'web-push', action: 'unsubscribe' } });
      toast({
        id: 'push-unsubscribe',
        title: t('unsubscribeFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: webPushKeys.status() }),
  });

  const status = statusQuery.data;
  return {
    status,
    isLoading: isSignedIn && (statusQuery.isLoading || vapidKeyQuery.isLoading),
    isAvailable: Boolean(vapidKeyQuery.data) && status !== undefined && status !== 'unsupported',
    isPending: subscribe.isPending || unsubscribe.isPending,
    subscribe: () => subscribe.mutate(),
    unsubscribe: () => unsubscribe.mutate(),
  };
}

export function useUpdatePushPreferencesMutation() {
  const t = useTranslations('account.push.toast');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const queryKey = webPushKeys.preferences();

  return useMutation({
    mutationFn: webPushApi.updatePreferences,
    onMutate: async (next: PushPreferences) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<PushPreferences>(queryKey);
      queryClient.setQueryData(queryKey, next);
      return { previous };
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, saved);
      capturePosthogEvent('push_preferences_update', { preferences: saved, success: true });
      toast({ id: 'push-preferences', title: t('preferencesUpdated'), variant: 'success' });
    },
    onError: (error, _next, context) => {
      queryClient.setQueryData(queryKey, context?.previous);
      captureSentryException(error, {
        tags: { feature: 'web-push', action: 'update_preferences' },
      });
      toast({
        id: 'push-preferences',
        title: t('preferencesFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });
}

export function useSendTestPushMutation() {
  const t = useTranslations('account.push.toast');
  const { toast } = useToast();

  return useMutation({
    mutationFn: webPushApi.sendTestNotification,
    onSuccess: () => toast({ id: 'push-test', title: t('testSent'), variant: 'success' }),
    onError: (error) =>
      toast({
        id: 'push-test',
        title: t('testFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      }),
  });
}

function toSubscriptionInput(subscription: PushSubscription): PushSubscriptionInput {
  const { endpoint, keys } = subscription.toJSON();
  return {
    endpoint: endpoint!,
    keys: { p256dh: toBase64(keys!.p256dh), auth: toBase64(keys!.auth) },
  };
}

/** `toJSON` encodes the keys as base64url; the API stores standard base64. */
function toBase64(base64url: string): string {
  return base64url.replace(/-/g, '+').replace(/_/g, '/');
}
