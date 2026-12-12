import type { ConceptId, DiagramResult, Review, ReviewDecision } from '../types';
import { DiagramPreview } from './DiagramPreview';
import { ValidationResults } from './ValidationResults';
import { ReviewActions } from './ReviewActions';

interface Props {
  results: DiagramResult[];
  reviews: Partial<Record<ConceptId, Review>>;
  onSave: (conceptId: ConceptId, decision: ReviewDecision | null, note: string) => void;
}

const STATUS_STYLE: Record<DiagramResult['status'], string> = {
  passed: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  failed: 'bg-rose-50 text-rose-800 ring-rose-200',
  error: 'bg-amber-50 text-amber-900 ring-amber-200',
};

export function ResultsTable({ results, reviews, onSave }: Props) {
  if (results.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">
        No saved diagrams yet. Run <code className="rounded bg-stone-100 px-1">npm run generate:initial</code> on the server, then reload.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="min-w-[1200px] divide-y divide-stone-200 text-left text-sm">
        <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
          <tr>
            <th className="px-3 py-2">Concept</th>
            <th className="px-3 py-2">Subject</th>
            <th className="px-3 py-2">Preview</th>
            <th className="px-3 py-2">Validation</th>
            <th className="px-3 py-2">Model</th>
            <th className="px-3 py-2">Tokens (in / out)</th>
            <th className="px-3 py-2">Est. cost</th>
            <th className="px-3 py-2">Retries (validation / API)</th>
            <th className="px-3 py-2">Review</th>
            <th className="px-3 py-2">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {results.map((r) => {
            const review = reviews[r.id];
            return (
              <tr key={r.id} className="align-top">
                <td className="px-3 py-3">
                  <div className="font-medium text-stone-900">{r.concept}</div>
                  <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] ring-1 ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                </td>
                <td className="px-3 py-3 text-stone-700">{r.subject}</td>
                <td className="w-80 min-w-[260px] px-3 py-3"><DiagramPreview svg={r.svg} title={r.concept} /></td>
                <td className="w-96 min-w-[300px] px-3 py-3"><ValidationResults checks={r.checks} /></td>
                <td className="px-3 py-3 text-xs text-stone-700">{r.model}</td>
                <td className="px-3 py-3 text-xs tabular-nums text-stone-700">{r.inputTokens} / {r.outputTokens}</td>
                <td className="px-3 py-3 text-xs tabular-nums text-stone-700">{r.estimatedCostUSD === null ? 'unavailable' : `${r.estimatedCostUSD.toFixed(6)}`}</td>
                <td className="px-3 py-3 text-xs tabular-nums text-stone-700">{r.validationRetries} / {r.apiRetries}</td>
                <td className="px-3 py-3 text-xs text-stone-700">{review?.decision ?? 'pending'}</td>
                <td className="w-64 px-3 py-3"><ReviewActions conceptId={r.id} review={review} onSave={onSave} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
