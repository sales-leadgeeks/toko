/** Errors thrown by the API client. User-facing texts come from `@/shared/lib/error-messages`. */

export class ApiClientError extends Error {
  /** From `Retry-After` (429/503); undefined when absent or not exposed to the page (CORS). */
  retryAfterMs?: number;

  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: Record<string, any>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export class AuthError extends ApiClientError {
  constructor(message: string, code: string, status: 401 | 403, details?: Record<string, any>) {
    super(message, code, status, details);
    this.name = 'AuthError';
  }
}

/** No response arrived: offline, DNS, CORS, TLS, or a dropped connection. */
export class NetworkError extends Error {
  constructor(message = 'The network request failed', options?: ErrorOptions) {
    super(message, options);
    this.name = 'NetworkError';
  }
}

/**
 * The client gave up waiting. A `NetworkError`, because the outcome is just as unknown: the server
 * may or may not have processed a write, so idempotency keys must be reused.
 */
export class TimeoutError extends NetworkError {
  constructor(message = 'The request timed out', options?: ErrorOptions) {
    super(message, options);
    this.name = 'TimeoutError';
  }
}

/** The caller cancelled the request. */
export class AbortError extends Error {
  constructor(message = 'The request was aborted', options?: ErrorOptions) {
    super(message, options);
    this.name = 'AbortError';
  }
}
