import * as z from 'zod';

import { geocodeRoute, pickAddress } from '../_lib/proxy';

const schema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const POST = geocodeRoute({
  schema,
  path: 'reverse',
  // Five decimals are about a metre, and make repeated lookups share a cache entry.
  toParams: ({ lat, lng }) => ({ lat: lat.toFixed(5), lon: lng.toFixed(5) }),
  toResult: (data) => {
    const record = (data ?? {}) as Record<string, unknown>;
    return {
      address: pickAddress(record.address),
      displayName: typeof record.display_name === 'string' ? record.display_name : null,
    };
  },
});
