import { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import type { ConceptSummary, DiagramResult } from '../types';
import { api, ApiError } from '../services/api';
import { DiagramPreview } from './DiagramPreview';
import { ValidationResults } from './ValidationResults';

interface Props {
  concepts: ConceptSummary[];
}

type State =
  | { kind: 'idle' }
  | { kind: 'loading'; conceptId: string }
  | { kind: 'done'; result: DiagramResult }
  | { kind: 'error'; message: string };

/**
 * Turns a raw Gemini error (often a JSON string) into a short message a reviewer can act on.
 * Quota and rate-limit errors are named explicitly, because they are the most common cause.
 */
export function friendlyError(raw: string | undefined): string {
  if (!raw) return 'an unknown error occurred. Try again later.';
  let message = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (parsed.error?.message) message = parsed.error.message;
  } catch {
    // Not JSON; use the text as it is.
  }
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'the Gemini free-tier quota is exhausted. Try again after it resets, or enable billing on the key.';
  }
  return message.length > 240 ? `${message.slice(0, 240)}…` : message;
}

/** Generates one selected concept live. Calls the server, which calls Gemini. */
export function GenerateDialog({ concepts }: Props) {
  const [conceptId, setConceptId] = useState<string>(concepts[0]?.id ?? '');
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function run() {
    setState({ kind: 'loading', conceptId });
    try {
      const { result } = await api.generate(conceptId);
      setState({ kind: 'done', result });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Generation failed for an unknown reason.';
      setState({ kind: 'error', message });
    }
  }

  const busy = state.kind === 'loading';

  return (
    <section aria-labelledby="generate-heading" className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 id="generate-heading" className="text-sm font-semibold text-stone-900">Generate a diagram live</h2>
      <p className="mb-3 text-xs text-stone-500">Calls Gemini once for the selected concept. Takes up to a minute; retries are applied automatically.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          aria-label="Concept to generate"
          value={conceptId}
          onChange={(e) => setConceptId(e.target.value)}
          disabled={busy}
          className="rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"
        >
          {concepts.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.subject})</option>
          ))}
        </select>
        <button
          type="button"
          onClick={run}
          disabled={busy || !conceptId}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-60"
        >
          {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />}
          {busy ? 'Generating…' : 'Generate'}
        </button>
      </div>

      <div aria-live="polite" className="mt-3 text-sm">
        {state.kind === 'loading' && <p className="text-stone-600">Asking Gemini for a diagram. Validation runs after each attempt.</p>}
        {state.kind === 'error' && (
          <p role="alert" className="rounded-md bg-rose-50 p-2 text-rose-900">{state.message}</p>
        )}
        {state.kind === 'done' && state.result.status === 'error' && (
          <p role="alert" className="rounded-md bg-rose-50 p-2 text-rose-900">
            Generation failed: {friendlyError(state.result.error)}
          </p>
        )}
        {state.kind === 'done' && (
          <div className="grid gap-3 md:grid-cols-2">
            <DiagramPreview svg={state.result.svg} title={state.result.concept} />
            <div className="space-y-2">
              <p className="text-xs text-stone-600">
                Status: <strong>{state.result.status}</strong> · validation retries {state.result.validationRetries} · API retries {state.result.apiRetries}
              </p>
              <ValidationResults checks={state.result.checks} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
