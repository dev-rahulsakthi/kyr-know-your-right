export type HttpErrorKind =
  | "timeout"
  | "rate_limited"
  | "auth"
  | "upstream_down"
  | "bad_request";

export class HttpClientError extends Error {
  kind: HttpErrorKind;
  status: number;

  constructor(kind: HttpErrorKind, status: number, message: string) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export interface OutboundFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
  timeoutMs?: number;
  /** Set false for billable requests (e.g. eCourts search or case detail) so they never retry. */
  retryOnServerOrNetwork?: boolean;
  backoffMs?: number;
  fetcher?: typeof fetch;
}

export function classifyHttpStatus(status: number): HttpErrorKind {
  if (status === 408 || status === 504) return "timeout";
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 402 || status === 403) return "auth";
  if (status >= 400 && status < 500) return "bad_request";
  return "upstream_down";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Shared outbound fetch helper:
 * - Explicit AbortController timeout
 * - At most 1 retry with short backoff on network errors or 5xx ONLY (never 4xx, never when retryOnServerOrNetwork=false)
 * - Never includes request body, headers, or user text in thrown errors
 */
export async function outboundFetch(
  url: string,
  options: OutboundFetchOptions = {}
): Promise<Response> {
  const {
    method = "GET",
    headers,
    body,
    timeoutMs = 15_000,
    retryOnServerOrNetwork = true,
    backoffMs = 300,
    fetcher = fetch,
  } = options;

  const maxAttempts = retryOnServerOrNetwork ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetcher(url, {
        method,
        headers,
        body,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        return res;
      }

      // Never retry 4xx
      if (res.status >= 400 && res.status < 500) {
        return res;
      }

      // 5xx: retry once if allowed
      if (attempt < maxAttempts) {
        await sleep(backoffMs);
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" || err.message.toLowerCase().includes("abort"));

      if (attempt < maxAttempts) {
        await sleep(backoffMs);
        continue;
      }

      if (isAbort) {
        throw new HttpClientError("timeout", 504, "Upstream request timed out");
      }
      throw new HttpClientError(
        "upstream_down",
        502,
        "Upstream network request failed"
      );
    }
  }

  throw new HttpClientError("upstream_down", 502, "Upstream request failed");
}
