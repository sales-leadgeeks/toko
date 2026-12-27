// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetGeocodeStateForTests } from '@/app/api/geocode/_lib/proxy';
import { POST as reverse } from '@/app/api/geocode/reverse/route';
import { POST as search } from '@/app/api/geocode/search/route';

const provider = vi.fn();

function post(handler: typeof search, body: unknown, headers: Record<string, string> = {}) {
  return handler(
    new Request('http://localhost:3000/api/geocode/x', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const PLACE = {
  place_id: 1,
  display_name: 'Jl. Mawar 1, Jakarta',
  lat: '-6.2',
  lon: '106.8',
  licence: 'x',
  address: { road: 'Jl. Mawar', city: 'Jakarta', postcode: '10220', amenity: 'x' },
};

beforeEach(() => {
  resetGeocodeStateForTests();
  provider.mockReset().mockImplementation(async () => Response.json([PLACE]));
  vi.stubGlobal('fetch', provider);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('geocoding routes', () => {
  it('ask one fixed host with known parameters and return only the needed fields', async () => {
    const response = await post(search, { q: 'Jl. Mawar 1&format=xml', limit: 2, host: 'evil' });

    expect(await response.json()).toEqual([
      {
        place_id: 1,
        display_name: 'Jl. Mawar 1, Jakarta',
        lat: '-6.2',
        lon: '106.8',
        address: { road: 'Jl. Mawar', city: 'Jakarta', postcode: '10220' },
      },
    ]);
    const url = new URL(provider.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe('https://nominatim.openstreetmap.org/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      format: 'json',
      q: 'Jl. Mawar 1&format=xml',
      limit: '2',
      addressdetails: '1',
    });
    expect(provider.mock.calls[0][1]).toMatchObject({ redirect: 'error' });
  });

  it.each([
    [search, { q: 'ab' }],
    [search, { q: 'a'.repeat(201) }],
    [search, { q: 'jakarta', limit: 500 }],
    [search, 'not json'],
    [search, { q: 'jakarta', padding: 'x'.repeat(3000) }],
    [reverse, { lat: 91, lng: 0 }],
    [reverse, { lat: '1', lng: 0 }],
    [reverse, {}],
  ])('refuse bad input without asking the provider', async (handler, body) => {
    expect((await post(handler, body)).status).toBe(400);
    expect(provider).not.toHaveBeenCalled();
  });

  it('refuse other sites', async () => {
    const response = await post(search, { q: 'jakarta' }, { 'sec-fetch-site': 'cross-site' });
    expect(response.status).toBe(403);
    expect(provider).not.toHaveBeenCalled();
  });

  it('answer a repeated lookup from memory', async () => {
    provider.mockImplementation(async () => Response.json(PLACE));
    await post(reverse, { lat: -6.2000001, lng: 106.8 });
    const response = await post(reverse, { lat: -6.2000002, lng: 106.8 });
    expect(await response.json()).toMatchObject({ displayName: 'Jl. Mawar 1, Jakarta' });
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('limit one visitor without affecting the next', async () => {
    const from = (ip: string) => post(search, { q: 'jakarta' }, { 'x-forwarded-for': ip });
    for (let i = 0; i < 30; i += 1) expect((await from('1.1.1.1')).status).toBe(200);
    const refused = await from('1.1.1.1');
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await from('2.2.2.2')).status).toBe(200);
  });

  it('hide provider failures and never log the address', async () => {
    const logs = (['log', 'warn', 'error'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    provider.mockRejectedValue(new Error('connect ETIMEDOUT for Jl. Mawar'));
    const response = await post(search, { q: 'Jl. Mawar 1' });
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('Mawar');
    logs.forEach((log) => expect(log).not.toHaveBeenCalled());
  });
});
