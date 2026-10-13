import { ApiError } from "@/services/error";

/**
 * GMB-RECOVERY-1: the ONLY automatic retries any GMB request makes — two READ queries, and only for
 * failures that are transient by construction. Production showed both kinds: a 502/503 while a backend
 * container is being replaced (the gateway cannot reach it for a few seconds), and a 504 when live
 * Google discovery outlasts the gateway timeout. Everything else GMB does keeps `retry: false`
 * (`hooks/gmb/__tests__/retry-policy.test.ts` enforces that, and allows only these two policies).
 *
 * Decided from `ApiError.status` alone (the interceptor maps a network failure to status 0 and a
 * gateway's HTML error page to its HTTP status). Any other error — a 4xx, a 500, or a non-`ApiError`
 * thrown by our own code — is never retried. The interceptor itself retries only a 401 (silent
 * refresh), so these retries never stack with another retry layer.
 */

/** `GET /gmb/accounts` is a plain database read: retrying a gateway timeout repeats nothing costly. */
const ACCOUNTS_TRANSIENT_STATUSES: ReadonlySet<number> = new Set([0, 502, 503, 504]);
export const GMB_ACCOUNTS_MAX_RETRIES = 2;
export const GMB_ACCOUNTS_RETRY_DELAYS_MS: readonly number[] = [1_000, 3_000];

/** `GET /gmb/accounts/{id}/locations` is live Google discovery, rate-limited 10/60s. A 504 may already
 * have run the Google calls and spent quota, so it is NOT retried; only "never reached the service"
 * failures (network, 502, 503) get one delayed retry. */
const LOCATIONS_TRANSIENT_STATUSES: ReadonlySet<number> = new Set([0, 502, 503]);
export const GMB_LOCATIONS_MAX_RETRIES = 1;
export const GMB_LOCATIONS_RETRY_DELAY_MS = 3_000;

function isTransient(error: unknown, statuses: ReadonlySet<number>): boolean {
  return error instanceof ApiError && statuses.has(error.status);
}

/** TanStack `retry` callback: `failureCount` is 0 when deciding the first retry. */
export function retryTransientGmbAccountsRead(failureCount: number, error: unknown): boolean {
  return failureCount < GMB_ACCOUNTS_MAX_RETRIES && isTransient(error, ACCOUNTS_TRANSIENT_STATUSES);
}

export function gmbAccountsRetryDelay(failureCount: number): number {
  return GMB_ACCOUNTS_RETRY_DELAYS_MS[Math.min(failureCount, GMB_ACCOUNTS_RETRY_DELAYS_MS.length - 1)];
}

export function retryTransientGmbLocationsRead(failureCount: number, error: unknown): boolean {
  return failureCount < GMB_LOCATIONS_MAX_RETRIES && isTransient(error, LOCATIONS_TRANSIENT_STATUSES);
}

export function gmbLocationsRetryDelay(): number {
  return GMB_LOCATIONS_RETRY_DELAY_MS;
}
