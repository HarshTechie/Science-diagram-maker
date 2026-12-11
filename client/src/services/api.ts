import type { ConceptSummary, DiagramResult, ResultsFile } from '../types';

/** Base URL for the API. Empty in development (Vite proxy); set VITE_API_URL in production. */
const BASE = import.meta.env.VITE_API_URL ?? '';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const response = await fetch(`${BASE}/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      signal: controller.signal,
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      throw new ApiError(body.error ?? `Request failed with HTTP ${response.status}.`, response.status);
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
