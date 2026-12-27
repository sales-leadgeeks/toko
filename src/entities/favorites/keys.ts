/** Favorites of one account, or of this device while nobody is signed in. */
export function getFavoritesQueryKey(userId?: string) {
  return ['favorites', userId ?? 'guest'] as const;
}
