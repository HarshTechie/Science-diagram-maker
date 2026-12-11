import { useEffect, useState } from 'react';
import type { ConceptSummary, ResultsFile } from '../types';
import { api, ApiError } from '../services/api';
import { useReviews } from '../hooks/useReviews';
import { DashboardHeader } from '../components/DashboardHeader';
import { StatsCards } from '../components/StatsCards';
import { ResultsTable } from '../components/ResultsTable';
import { GenerateDialog } from '../components/GenerateDialog';

/** Loads the saved results on mount. Does not call Gemini. */
export function Dashboard() {
  const [file, setFile] = useState<ResultsFile | null>(null);
  const [concepts, setConcepts] = useState<ConceptSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { reviews, save } = useReviews();

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.results(), api.concepts()])
      .then(([results, list]) => {
        if (cancelled) return;
        setFile(results);
        setConcepts(list.concepts);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load results.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-stone-50">
      <DashboardHeader />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {error && <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
        {!file && !error && <p className="text-sm text-stone-500">Loading saved diagrams…</p>}
        {file && (
          <>
            <StatsCards results={file.results} />
            <ResultsTable results={file.results} reviews={reviews} onSave={save} />
            {file.generatedAt === null && <p className="text-xs text-stone-500">{file.note}</p>}
          </>
        )}
        {concepts.length > 0 && <GenerateDialog concepts={concepts} />}
      </main>
    </div>
  );
}
