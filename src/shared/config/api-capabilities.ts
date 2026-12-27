import { isMockEnvironment } from './env';

/**
 * UI that is finished but waits for its `toko-api` endpoint (docs/API_REQUESTS.md).
 * Set an entry to `true` once the endpoint is deployed and verified against the
 * real API; then remove the entry and its checks. Mock environments show every
 * entry, so the UI stays covered by tests in the meantime.
 */
const LIVE_API_CAPABILITIES = {
  /** REQ-002 */
  questionAnswers: false,
  /** REQ-003 */
  reviewVotes: false,
  /** REQ-004 */
  savedSearches: false,
  /** REQ-016 */
  loyaltyRewards: false,
  /** REQ-016: orders earn no points yet, so every customer would see an empty programme. */
  loyaltyEarning: false,
  /** REQ-025: the API stores the email choices, but the emails it sends do not follow them yet. */
  emailPreferences: false,
} as const satisfies Record<string, boolean>;

export type ApiCapability = keyof typeof LIVE_API_CAPABILITIES;

export function hasApiCapability(capability: ApiCapability): boolean {
  return LIVE_API_CAPABILITIES[capability] || isMockEnvironment();
}
