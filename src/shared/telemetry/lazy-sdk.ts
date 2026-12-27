import { consentStatus, subscribeToConsent } from '@/shared/consent/store';

const MAX_QUEUED = 30;

interface LazySdkOptions<T> {
  /** Downloads and starts the SDK. Called only with analytics consent. */
  start: () => Promise<T>;
  /** Ends collection and removes what the SDK stored; called when consent is withdrawn. */
  stop: (sdk: T) => void;
  /** Continues after consent was withdrawn and given again on the same page. */
  resume: (sdk: T) => void;
}

/**
 * Keeps an analytics or monitoring SDK out of the page until the visitor allows it. Calls made while
 * the SDK is on its way are queued (bounded); without consent they are dropped, never stored.
 */
export function createLazySdk<T>({ start, stop, resume }: LazySdkOptions<T>) {
  let sdk: T | null = null;
  let isActive = false;
  let isStarting = false;
  let isSubscribed = false;
  let queue: ((sdk: T) => void)[] = [];

  const flush = (client: T) => {
    const calls = queue;
    queue = [];
    calls.forEach((call) => call(client));
  };

  const activate = () => {
    if (isActive || isStarting) return;
    if (sdk) {
      isActive = true;
      resume(sdk);
      flush(sdk);
      return;
    }
    isStarting = true;
    start()
      .then((client) => {
        sdk = client;
        isActive = true;
        // Consent may have been withdrawn during the download.
        if (consentStatus('analytics') === 'granted') flush(client);
        else sync();
      })
      .catch(() => {
        // Blocked by an extension or offline: the site works the same without it.
        queue = [];
      })
      .finally(() => {
        isStarting = false;
      });
  };

  const sync = () => {
    const status = consentStatus('analytics');
    if (status === 'granted') {
      activate();
      return;
    }
    if (status === 'refused') queue = [];
    if (isActive && sdk) {
      isActive = false;
      stop(sdk);
    }
  };

  /** Starts following the visitor's choice; safe to call often. */
  const init = () => {
    if (isSubscribed || typeof window === 'undefined') return;
    isSubscribed = true;
    subscribeToConsent(sync);
    sync();
  };

  return {
    init,
    run(call: (sdk: T) => void) {
      init();
      if (isActive && sdk) call(sdk);
      else if (consentStatus('analytics') !== 'refused' && queue.length < MAX_QUEUED) {
        queue.push(call);
      }
    },
    /** The running SDK, or null while it is loading or not allowed. */
    current: () => (isActive ? sdk : null),
  };
}
