/** Dead-letter DTOs of the background job queue. */

export interface DeadLetterEntry {
  id: string;
  /** Job kind, for example `webhook-delivery` or `email-delivery`. */
  kind: string;
  idempotencyKey: string;
  attempts: number;
  lastError?: string | null;
  createdAt: string;
}

export interface DeadLetterReplayResult {
  /** Ids queued again; `null` when there are none. */
  replayed: string[] | null;
  /** Reason by id; absent when every entry was queued. */
  failed?: Record<string, string>;
}
