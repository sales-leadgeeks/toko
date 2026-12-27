import type * as z from 'zod';

import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
  isCsrfError,
} from './csrf';
import { AbortError, ApiClientError, AuthError, NetworkError, TimeoutError } from './errors';
import { endSession, getAccessToken, refreshAccessToken, setAccessToken } from './session';
import {
  createResponseError,
  type Deadline,
  executeFetch,
  REQUEST_TIMEOUT_MS,
  setTenantHeader,
  startDeadline,
} from './transport';

import { parseContentDispositionFilename } from '@/lib/download';

interface ApiClientBaseOptions extends RequestInit {
  requiresAuth?: boolean;
  /** Overrides the default limit for this kind of request (`REQUEST_TIMEOUT_MS`). */
  timeoutMs?: number;
}

interface ApiClientSchemaOptions<T> extends ApiClientBaseOptions {
  schema: z.ZodType<T>;
}

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function methodOf(init: RequestInit) {
  return (init.method ?? 'GET').toUpperCase();
}

function defaultTimeout(init: RequestInit): number {
  if (init.body instanceof FormData) return REQUEST_TIMEOUT_MS.upload;
  return SAFE_METHODS.includes(methodOf(init)) ? REQUEST_TIMEOUT_MS.read : REQUEST_TIMEOUT_MS.write;
}

/**
 * Sends a request through the shared pipeline and hands the successful response to `read`, both
 * under one time limit. Throws `ApiClientError` / `AuthError` for a non-2xx answer, `TimeoutError`,
 * `AbortError` or `NetworkError` when there is none.
 */
async function request<T>(
  path: string,
  options: ApiClientBaseOptions,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  const { timeoutMs = defaultTimeout(options), signal, ...rest } = options;
  const deadline = startDeadline(timeoutMs, signal);
  try {
    return await read(await sendRequest(path, rest, deadline));
  } catch (error) {
    throw deadline.toError(error);
  } finally {
    deadline.clear();
  }
}

/**
 * Tenant header, bearer token, double-submit CSRF, one refresh on 401 and one CSRF retry on 403.
 * Resolves with the successful `Response` (body unread).
 */
async function sendRequest(
  path: string,
  options: Omit<ApiClientBaseOptions, 'timeoutMs' | 'signal'>,
  deadline: Deadline,
): Promise<Response> {
  const { headers: initialHeaders, requiresAuth = false, ...init } = options;
  const headers = new Headers(initialHeaders);
  setTenantHeader(headers);

  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const token = requiresAuth ? getAccessToken() : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  if (!SAFE_METHODS.includes(methodOf(init)) && !headers.has(CSRF_HEADER_NAME)) {
    let csrf = getCsrfTokenFromCookie();
    // The API exempts bearer requests, so only the others need the cookie to exist.
    if (!csrf && !headers.has('Authorization')) {
      csrf = await ensureCsrfToken();
      if (!csrf) {
        throw new ApiClientError(
          'CSRF token cookie (X-CSRF-Token) is missing after bootstrap',
          'CSRF_TOKEN_MISSING',
          403,
        );
      }
    }
    if (csrf) headers.set(CSRF_HEADER_NAME, csrf);
  }

  const send = () => executeFetch(path, { ...init, headers }, deadline);
  let response = await send();

  // Only a session that existed can be refreshed: without a token the user is a guest (or has just
  // signed out), and the leftover refresh cookie must not sign them back in.
  if (response.status === 401 && token) {
    const newToken = await refreshAccessToken(token);
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      response = await send();
      // Refused with a brand-new token as well: only signing in again can help.
      if (response.status === 401) endSession('expired');
    }
  }

  if (await isCsrfError(response)) {
    const refreshedCsrf = await ensureCsrfToken(true);
    if (refreshedCsrf) {
      headers.set(CSRF_HEADER_NAME, refreshedCsrf);
      response = await send();
    }
  }

  if (!response.ok) throw await createResponseError(response);
  return response;
}

export async function apiClient<T>(path: string, options: ApiClientSchemaOptions<T>): Promise<T>;
export async function apiClient<T = unknown>(
  path: string,
  options?: ApiClientBaseOptions,
): Promise<T>;
export async function apiClient<T = unknown>(
  path: string,
  options: ApiClientSchemaOptions<T> | ApiClientBaseOptions = {},
): Promise<T> {
  const { schema, ...init } = options as Partial<ApiClientSchemaOptions<T>>;
  return request(path, init, async (response) => {
    if (response.status === 204) return undefined as T;
    const data: unknown = await response.json();
    return schema ? schema.parse(data) : (data as T);
  });
}

export interface ApiDownload {
  blob: Blob;
  /** From `Content-Disposition`; null when absent or not exposed to the page (CORS). */
  filename: string | null;
  /** The raw Content-Disposition header, or null when absent or not exposed by CORS. */
  contentDisposition: string | null;
}

/**
 * GETs a file (an invoice PDF, a CSV export) through the same auth, tenant,
 * refresh and error pipeline as `apiClient`, returning the body untouched as a
 * Blob. Error responses still carry the JSON error envelope and surface as
 * `ApiClientError` / `AuthError`.
 */
export async function apiDownload(
  path: string,
  options: ApiClientBaseOptions & { accept?: string } = {},
): Promise<ApiDownload> {
  const { accept, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  if (accept) requestHeaders.set('Accept', accept);
  return request(
    path,
    { timeoutMs: REQUEST_TIMEOUT_MS.download, ...rest, method: 'GET', headers: requestHeaders },
    async (response) => {
      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      return {
        blob,
        filename: parseContentDispositionFilename(contentDisposition),
        contentDisposition,
      };
    },
  );
}

export { parseContentDispositionFilename };
export { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, ensureCsrfToken, getCsrfTokenFromCookie };
export { getAccessToken, setAccessToken };
export { AbortError, ApiClientError, AuthError, NetworkError, TimeoutError };
