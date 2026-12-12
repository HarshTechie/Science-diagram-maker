import type { DiagramResult } from '../types';

export function StatsCards({ results }: { results: DiagramResult[] }) {
  const total = results.length;
  const passed = results.filter((r) => r.status === 'passed').length;
  const failed = results.filter((r) => r.status !== 'passed').length;
  const priced = results.filter((r) => r.estimatedCostUSD !== null);
  const cost = priced.reduce((sum, r) => sum + (r.estimatedCostUSD ?? 0), 0);
  const items = [
    { label: 'Total diagrams', value: String(total) },
    { label: 'Passed validation', value: String(passed) },
    { label: 'Failed validation', value: String(failed) },
    { label: 'Estimated generation cost', value: priced.length === 0 ? 'unavailable' : `${cost.toFixed(4)}${priced.length < results.length ? ' (partial)' : ''}` },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border border-stone-200 bg-white p-4">
          <dt className="text-xs text-stone-500">{item.label}</dt>
          <dd className="mt-1 text-2xl font-semibold text-stone-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
