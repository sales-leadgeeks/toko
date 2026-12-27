import * as z from 'zod';

import { geocodeRoute, pickAddress } from '../_lib/proxy';

const schema = z.object({
  q: z.string().trim().min(3).max(200),
  limit: z.number().int().min(1).max(10).default(5),
});

export const POST = geocodeRoute({
  schema,
  path: 'search',
  toParams: ({ q, limit }) => ({ q, limit: String(limit), addressdetails: '1' }),
  toResult: (data) =>
    (Array.isArray(data) ? (data as Record<string, unknown>[]) : []).map((item) => ({
      place_id: item.place_id,
      display_name: item.display_name,
      lat: item.lat,
      lon: item.lon,
      address: pickAddress(item.address),
    })),
});
