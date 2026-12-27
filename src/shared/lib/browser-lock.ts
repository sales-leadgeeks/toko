/**
 * Runs `task` while no other tab of this browser holds the lock `name` (Web Locks API). Not
 * reentrant: a task must not ask for its own lock. Without support the task simply runs.
 */
export function withBrowserLock<T>(name: string, task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(name, task) as Promise<T>) : task();
}
