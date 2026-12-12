import type { ConceptSummary, DiagramResult, ResultsFile } from '../types';

/**
 * Turns VITE_API_URL into the backend origin. Tolerates the common mistakes that otherwise
 * produce 404s: surrounding spaces, a trailing slash (→ //api/...), a trailing /api
 * (→ /api/api/...) and a missing scheme (→ a path on the frontend's own domain).
 * Empty means "same origin": in development the Vite proxy forwards /api to localhost:8080.
 */
export function resolveApiBase(raw: string | undefined): string {
  let base = (raw ?? '').trim().replace(/\/+$/, '');
  base = base.replace(/\/api$/i, '');
  if (base && !/^https?:\/\//i.test(base)) base = `https://${base}`;
  return base;
}

export const API_BASE = resolveApiBase(import.meta.env.VITE_API_URL);

/** Builds the full URL for an API path such as "/results" or "results". Always exactly one /api/ prefix. */
export function apiUrl(path: string, base: string = API_BASE): string {
  return `${base}/api/${path.replace(/^\/+/, '')}`;
}

if (import.meta.env.PROD && !API_BASE) {
  // Vite inlines VITE_* values at build time. Without it, /api/* goes to the frontend host and 404s.
  console.error(
    '[api] VITE_API_URL was not set when this bundle was built, so API calls go to this site and will fail. ' +
      'Set VITE_API_URL to the backend origin in the hosting provider and rebuild.',
  );
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  const url = apiUrl(path);
  try {
    const response = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      signal: controller.signal,
    });
    const text = await response.text();
    let body: ({ error?: string } & Record<string, unknown>) | null = null;
    try {
      body = text ? (JSON.parse(text) as { error?: string }) : null;
    } catch {
      body = null;
    }
    if (!response.ok) {
      throw new ApiError(body?.error ?? `Request to ${url} failed with HTTP ${response.status}.`, response.status);
    }
    if (body === null) {
      // e.g. an HTML page from the frontend host because the API base URL is wrong.
      throw new ApiError(`The server at ${url} did not return JSON. Check the API URL configuration.`, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if ((error as Error).name === 'AbortError') throw new ApiError('The request timed out. Try again.', 408);
    throw new ApiError('Could not reach the server. Check your connection or that the backend is running.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: () => request<{ status: string; model: string; geminiKeyConfigured: boolean }>('/health'),
  concepts: () => request<{ concepts: ConceptSummary[] }>('/concepts'),
  /** Reads the saved results. This never triggers Gemini. */
  results: () => request<ResultsFile>('/results'),
  generate: (conceptId: string) =>
    request<{ result: DiagramResult }>('/generate', { method: 'POST', body: JSON.stringify({ conceptId }) }),
};
