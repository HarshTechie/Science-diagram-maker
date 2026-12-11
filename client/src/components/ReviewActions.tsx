import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { ConceptId, Review, ReviewDecision } from '../types';

interface Props {
  conceptId: ConceptId;
  review: Review | undefined;
  onSave: (conceptId: ConceptId, decision: ReviewDecision | null, note: string) => void;
}

export function ReviewActions({ conceptId, review, onSave }: Props) {
  const [note, setNote] = useState(review?.note ?? '');

  // Keep the textarea in step when the saved review changes (e.g. another tab edited it).
  useEffect(() => setNote(review?.note ?? ''), [review?.note]);

  const decision = review?.decision ?? null;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button
          type="button"
          aria-pressed={decision === 'approved'}
          onClick={() => onSave(conceptId, decision === 'approved' ? null : 'approved', note)}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ring-1 ${
            decision === 'approved' ? 'bg-emerald-700 text-white ring-emerald-700' : 'bg-white text-emerald-800 ring-stone-300 hover:bg-emerald-50'
          }`}
        >
          <Check size={13} aria-hidden /> Approve
        </button>
        <button
          type="button"
          aria-pressed={decision === 'rejected'}
          onClick={() => onSave(conceptId, decision === 'rejected' ? null : 'rejected', note)}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ring-1 ${
            decision === 'rejected' ? 'bg-rose-700 text-white ring-rose-700' : 'bg-white text-rose-800 ring-stone-300 hover:bg-rose-50'
          }`}
        >
          <X size={13} aria-hidden /> Reject
        </button>
      </div>
      <label className="block text-xs text-stone-600">
        Reviewer note
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (review?.note ?? '') && onSave(conceptId, decision, note)}
          rows={2}
          maxLength={500}
          placeholder="Optional note"
          className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-900 focus:border-stone-500 focus:outline-none"
        />
      </label>
      <p className="text-[11px] text-stone-500">
        {decision ? `Saved as ${decision}${review?.reviewedAt ? ` · ${new Date(review.reviewedAt).toLocaleString()}` : ''}` : 'Not reviewed yet'}
      </p>
    </div>
  );
}
