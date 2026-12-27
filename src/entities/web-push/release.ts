import { webPushApi } from './api';

interface ReleaseOptions {
  /** There is no session of the subscribed user any more, so only the browser can end it. */
  localOnly?: boolean;
  /** The user signs out everywhere: their other devices must go quiet too. */
  everyDevice?: boolean;
}

/**
 * Stops push for this browser before a sign-out, so the next person using it does not receive the
 * previous user's order updates. Best effort: a sign-out never waits long for it or fails with it.
 */
export async function releasePushSubscription({
  localOnly = false,
  everyDevice = false,
}: ReleaseOptions = {}): Promise<void> {
  try {
    const subscription = await currentSubscription();
    await Promise.allSettled([
      everyDevice
        ? webPushApi.unsubscribe()
        : subscription && !localOnly && webPushApi.unsubscribe(subscription.endpoint),
      subscription?.unsubscribe(),
    ]);
  } catch {
    // Unsupported or blocked: there is no subscription to release.
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    const registration = await navigator.serviceWorker.getRegistration();
    return (await registration?.pushManager?.getSubscription()) ?? null;
  } catch {
    return null;
  }
}
