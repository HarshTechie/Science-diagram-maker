/**
 * API-level retry for transient Gemini failures (HTTP 429 and 503, plus network errors).
 * This is deliberately separate from SVG validation retries (see svgGenerator.ts).
 */
export const MAX_API_RETRIES = 3;
export const BASE_DELAY_MS = 1000;
export const MAX_DELAY_MS = 30_000;

export interface RetryableError {
  status?: number;
  retryAfterMs?: number;
  message: string;
}

export function isRetryable(error: RetryableError): boolean {
  // A daily quota is not cleared by backoff, so retrying only wastes requests.
  if (/per day|PerDay/i.test(error.message)) return false;
  if (error.status === 429 || error.status === 503) return true;
  // Network-level failures carry no HTTP status.
  return error.status === undefined && /ECONNRESET|ETIMEDOUT|fetch failed|network/i.test(error.message);
}

/** Exponential backoff with full jitter, honouring Retry-After when the server provides it. */
export function backoffDelayMs(retryIndex: number, retryAfterMs?: number, random = Math.random): number {
  if (retryAfterMs !== undefined && retryAfterMs > 0) return Math.min(retryAfterMs, MAX_DELAY_MS);
  const exp = Math.min(BASE_DELAY_MS * 2 ** retryIndex, MAX_DELAY_MS);
  return Math.floor(random() * exp);
}

export interface RetryOutcome<T> {
  value?: T;
  apiRetries: number;
  error?: Error;
}

/**
 * Runs `operation` once plus up to MAX_API_RETRIES retries for retryable errors.
 * `sleep` is injectable so tests can run without real waiting.
 */
export async function withApiRetry<T>(
  operation: () => Promise<T>,
  options: { sleep?: (ms: number) => Promise<void>; random?: () => number; maxRetries?: number } = {},
): Promise<RetryOutcome<T>> {
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const maxRetries = options.maxRetries ?? MAX_API_RETRIES;
  let apiRetries = 0;
  for (;;) {
    try {
      const value = await operation();
      return { value, apiRetries };
    } catch (caught) {
      const error = caught instanceof Error ? caught : new Error(String(caught));
      const info = error as Error & { status?: number; retryAfterMs?: number };
      const retryable = isRetryable({ status: info.status, retryAfterMs: info.retryAfterMs, message: error.message });
      if (!retryable || apiRetries >= maxRetries) {
        return { apiRetries, error };
      }
      await sleep(backoffDelayMs(apiRetries, info.retryAfterMs, options.random));
      apiRetries += 1;
    }
  }
}
