import { CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import type { ValidationChecks } from '../types';

const LABELS: { key: keyof Omit<ValidationChecks, 'errors'>; label: string; why: string }[] = [
  { key: 'validSvg', label: 'Valid SVG', why: 'Well-formed XML with an <svg> root.' },
  { key: 'insideViewBox', label: 'Inside viewBox', why: 'Required 0 0 800 500 canvas; nothing outside it.' },
  { key: 'hasTitle', label: 'Title', why: 'A meaningful <title> element.' },
  { key: 'hasThreeLabels', label: '3+ labels', why: 'At least three visible, non-empty text labels.' },
  { key: 'hasAnimation', label: 'Animation', why: 'A CSS or SMIL animation exists.' },
  { key: 'educationalContent', label: 'Concept content', why: 'Required terms for this concept appear in labels.' },
  { key: 'noLayoutCollisions', label: 'No collisions', why: 'Browser geometry: no overlapping labels, labels on lines, or intrusion into header, footer or explanation regions.' },
  { key: 'scientificAccuracy', label: 'Scientific rules', why: 'Concept-specific checks, such as 3-4-5 geometry, diameter through centre, equal currents, or particle spacing.' },
];

export function ValidationResults({ checks }: { checks: ValidationChecks | null }) {
  if (!checks) return <p className="text-xs text-stone-500">No validation report.</p>;
  return (
    <div className="space-y-2">
      <ul className="grid gap-1.5">
        {LABELS.map(({ key, label, why }) => {
          const value = checks[key];
          const Icon = value === true ? CheckCircle2 : value === false ? XCircle : MinusCircle;
          const tone = value === true ? 'text-emerald-700' : value === false ? 'text-rose-700' : 'text-stone-500';
          const status = value === true ? 'PASS' : value === false ? 'FAIL' : 'NOT RUN';
          return (
            <li key={key} className="flex items-start gap-2 text-xs" title={why}>
              <Icon size={14} className={`mt-0.5 shrink-0 ${tone}`} aria-hidden />
              <span className="text-stone-800">{label}</span>
              <span className={`ml-auto font-semibold ${tone}`}>{status}</span>
            </li>
          );
        })}
      </ul>
      {checks.errors.length > 0 && (
        <div className="rounded-md bg-rose-50 p-2 text-xs text-rose-900">
          <p className="mb-1 font-semibold">Why it failed</p>
          <ul className="list-disc space-y-0.5 pl-4">
            {checks.errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
