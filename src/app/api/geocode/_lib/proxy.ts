import 'server-only';

import { NextResponse } from 'next/server';
import type * as z from 'zod';

/**
 * Shared plumbing of the two geocoding routes. They are a transitional same-origin proxy: the
 * backend has no geocoding contract yet. When it does, change `src/lib/geocoding/client.ts` and
 * remove these routes.
 *
 * What people look up is their home address, so it arrives in the request body (URLs end up in
 * access logs), is never logged, and is cached in memory only.
 */
const PROVIDER = 'https://nominatim.openstreetmap.org';
const TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 2_000;

const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const cache = new Map<string, { expires: number; data: unknown }>();

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 30;
const visitors = new Map<string, { resetAt: number; count: number }>();

type ErrorCode = 'FORBIDDEN' | 'BAD_REQUEST' | 'RATE_LIMIT_EXCEEDED' | 'UNAVAILABLE';

function answer(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function refuse(code: ErrorCode, status: number, headers?: Record<string, string>) {
  return answer({ error: { code, message: code } }, status, headers);
}

/** Seconds to wait when the visitor is over the limit, else null. Per server instance. */
function overLimit(request: Request, now: number): number | null {
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const entry = visitors.get(visitor);
  if (!entry || entry.resetAt <= now) {
    if (visitors.size > 5_000) visitors.clear();
    visitors.set(visitor, { resetAt: now + RATE_WINDOW_MS, count: 1 });
    return null;
  }
  entry.count += 1;
  return entry.count > RATE_MAX ? Math.ceil((entry.resetAt - now) / 1000) : null;
}

async function askProvider(path: 'search' | 'reverse', params: URLSearchParams): Promise<unknown> {
  const url = `${PROVIDER}/${path}?${params.toString()}`;
  const cached = cache.get(url);
  if (cached && cached.expires > Date.now()) return cached.data;

  const response = await fetch(url, {
    headers: { 'User-Agent': 'toko/1.0 (storefront address lookup)', 'Accept-Language': 'id-ID' },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error('provider error');
  const data: unknown = await response.json();

  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(url, { expires: Date.now() + CACHE_TTL_MS, data });
  return data;
}

async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return null;
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Builds a route that validates the input, asks one fixed provider path and trims its answer. */
export function geocodeRoute<Input>({
  schema,
  path,
  toParams,
  toResult,
}: {
  schema: z.ZodType<Input>;
  path: 'search' | 'reverse';
  toParams: (input: Input) => Record<string, string>;
  toResult: (data: unknown) => unknown;
}) {
  return async function POST(request: Request) {
    // Only our own pages may use the provider through us.
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') return refuse('FORBIDDEN', 403);

    const wait = overLimit(request, Date.now());
    if (wait !== null) return refuse('RATE_LIMIT_EXCEEDED', 429, { 'Retry-After': String(wait) });

    const input = await readBody(request, schema);
    if (!input) return refuse('BAD_REQUEST', 400);

    try {
      const params = new URLSearchParams({ format: 'json', ...toParams(input) });
      return answer(toResult(await askProvider(path, params)));
    } catch {
      return refuse('UNAVAILABLE', 502);
    }
  };
}

const ADDRESS_FIELDS = [
  'road',
  'neighbourhood',
  'suburb',
  'village',
  'town',
  'city',
  'county',
  'state',
  'postcode',
  'country',
] as const;

/** The address parts the forms use; anything else the provider sends stays here. */
export function pickAddress(value: unknown): Record<string, string> | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    ADDRESS_FIELDS.flatMap((field) => {
      const part = record[field];
      return typeof part === 'string' ? [[field, part]] : [];
    }),
  );
}

export function resetGeocodeStateForTests() {
  cache.clear();
  visitors.clear();
}
