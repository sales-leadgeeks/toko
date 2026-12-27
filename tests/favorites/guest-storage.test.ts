import { beforeEach, describe, expect, it, vi } from 'vitest';

import { readGuestFavorites, writeGuestFavorites } from '@/entities/favorites/storage';
import type { FavoriteItem } from '@/entities/favorites/types';

describe('guest favorites storage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('writes and reads favorites from localStorage', () => {
    const favorites: FavoriteItem[] = [
      {
        productId: 'prod-1',
        productName: 'Product 1',
        productSlug: 'prod-1',
        price: 10000,
        imageUrl: 'http://img.com/1',
        createdAt: '2024-01-01T00:00:00Z',
      },
      {
        productId: 'prod-2',
        productName: 'Product 2',
        productSlug: 'prod-2',
        price: 20000,
        imageUrl: 'http://img.com/2',
        createdAt: '2024-01-02T00:00:00Z',
      },
    ];

    const success = writeGuestFavorites(favorites);
    expect(success).toBe(true);

    const retrieved = readGuestFavorites();
    expect(retrieved).toEqual(favorites);
  });

  it('returns empty array when no favorites stored', () => {
    const favorites = readGuestFavorites();
    expect(favorites).toEqual([]);
  });

  it('filters out invalid favorites when reading', () => {
    const invalidData = [
      {
        productId: 'valid-1',
        productName: 'Valid 1',
        productSlug: 'valid-1',
        price: 10000,
        imageUrl: 'http://img.com/1',
        createdAt: '2024-01-01T00:00:00Z',
      },
      { productId: 123, addedAt: '2024-01-02T00:00:00Z' },
      { invalid: 'object' },
      null,
      'string',
    ];

    localStorage.setItem('toko:favorites:guest', JSON.stringify(invalidData));

    const retrieved = readGuestFavorites();
    expect(retrieved).toEqual([
      {
        productId: 'valid-1',
        productName: 'Valid 1',
        productSlug: 'valid-1',
        price: 10000,
        imageUrl: 'http://img.com/1',
        createdAt: '2024-01-01T00:00:00Z',
      },
    ]);
  });

  it('handles corrupt JSON gracefully', () => {
    localStorage.setItem('toko:favorites:guest', '{invalid json');

    const favorites = readGuestFavorites();
    expect(favorites).toEqual([]);
  });

  it('handles storage quota exceeded gracefully', () => {
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const favorites: FavoriteItem[] = [
      {
        productId: 'test',
        productName: 'Test',
        productSlug: 'test',
        price: 1000,
        imageUrl: 'http://img.com/test',
        createdAt: '2024-01-01T00:00:00Z',
      },
    ];
    const success = writeGuestFavorites(favorites);

    expect(success).toBe(false);

    consoleWarnSpy.mockRestore();
  });
});
