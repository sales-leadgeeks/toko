export const notificationsKeys = {
  // The bell and the page ask for lists of different length, so the length is part of the key.
  list: (page: number, limit: number) => ['notifications', 'list', page, limit] as const,
  unreadCount: ['notifications', 'unreadCount'] as const,
};
