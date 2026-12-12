/**
 * Generates all five concepts once and writes data/results.json.
 * Run locally with GEMINI_API_KEY set: `npm run generate:initial`.
 * Refuses to run without a key, so no placeholder results can be written.
 */
import { CONCEPTS } from '../src/config/concepts.js';
import { env } from '../src/config/env.js';
import { generateDiagram } from '../src/services/svgGenerator.js';
import { loadResults, saveResults, archiveResults } from '../src/services/resultsStore.js';
import { logger } from '../src/utils/logger.js';
import { HISTORY_DIR } from '../src/services/resultsStore.js';

async function main(): Promise<void> {
  if (!env.geminiApiKey) {
    console.error('GEMINI_API_KEY is not set. Refusing to generate: no placeholder results will be written.');
    process.exit(1);
  }
  // Optional: CONCEPT_IDS=photosynthesis,series-circuit regenerates only those and keeps the rest.
  const only = process.env.CONCEPT_IDS?.split(',').map((x) => x.trim()).filter(Boolean);
  const targets = only ? CONCEPTS.filter((c) => only.includes(c.id)) : CONCEPTS;
  const existing = await loadResults();
  const byId = new Map(existing.results.map((r) => [r.id, r]));
  for (const concept of targets) {
    logger.info('initial', 'generating', { concept: concept.id });
    const fresh = await generateDiagram(concept);
    const previous = byId.get(concept.id);
    // Never replace a passing result with a failing one. The failed attempt is archived for comparison.
    // A failing attempt replaces the previous result only if it has fewer validation errors.
    // Passing results are never replaced by a failing attempt. Both versions are kept in history.
    const previousErrors = previous?.checks?.errors.length ?? Number.POSITIVE_INFINITY;
    const freshErrors = fresh.checks?.errors.length ?? Number.POSITIVE_INFINITY;
    if (previous && fresh.status !== 'passed' && (previous.status === 'passed' || freshErrors >= previousErrors)) {
      logger.warn('initial', 'kept previous result, new attempt not better', {
        concept: concept.id,
        newStatus: fresh.status,
        previousErrors,
        freshErrors,
      });
      await archiveResults([fresh], HISTORY_DIR);
      continue;
    }
    if (previous) await archiveResults([previous]);
    byId.set(concept.id, fresh);
  }
  const results = CONCEPTS.map((c) => byId.get(c.id)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  await saveResults(results);
  const passed = results.filter((r) => r.status === 'passed').length;
  logger.info('initial', 'saved results.json', { total: results.length, passed });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
