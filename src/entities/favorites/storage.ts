import type { FavoriteItem } from './types';

const FAVORITES_KEY = 'toko:favorites:guest';

function canUseStorage(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    const test = '__storage_test__';
    window.localStorage.setItem(test, test);
    window.localStorage.removeItem(test);
    return true;
  } catch {
    return false;
  }
}

export function readGuestFavorites(): FavoriteItem[] {
  if (!canUseStorage()) {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item): item is FavoriteItem =>
        item &&
        typeof item === 'object' &&
        typeof item.productId === 'string' &&
        typeof item.createdAt === 'string',
    );
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('Failed to read guest favorites:', error);
    }
    return [];
  }
}

export function writeGuestFavorites(items: FavoriteItem[]): boolean {
  if (!canUseStorage()) {
    return false;
  }

  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(items));
    return true;
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('Failed to write guest favorites:', error);
    }
    return false;
  }
}
