import { webPushApi } from './api';

/**
 * Stops push for this browser before a sign-out, so the next person using it does not receive the
 * previous user's order updates. Best effort: a sign-out never waits long for it or fails with it.
 */
export async function releasePushSubscription(): Promise<void> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return;
    await Promise.allSettled([
      webPushApi.unsubscribe(subscription.endpoint),
      subscription.unsubscribe(),
    ]);
  } catch {
    // Unsupported or blocked: there is no subscription to release.
  }
}
