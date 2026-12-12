/**
 * Re-runs validation on the SVGs already saved in results.json, without calling Gemini.
 * Use after validator rules change. Status is recomputed from the new checks. Before writing,
 * the previous file is archived under data/history/ so the change can be compared.
 */
import { CONCEPTS } from '../src/config/concepts.js';
import { loadResults, saveResults, archiveResults } from '../src/services/resultsStore.js';
import { validateSvg, statusFor } from '../src/services/svgGenerator.js';
import type { DiagramResult } from '../src/types/index.js';

async function main(): Promise<void> {
  const existing = await loadResults();
  const updated: DiagramResult[] = [];
  for (const concept of CONCEPTS) {
    const old = existing.results.find((r) => r.id === concept.id);
    if (!old || !old.svg) {
      console.log(`${concept.id}: no saved SVG, skipped`);
      if (old) updated.push(old);
      continue;
    }
    const checks = await validateSvg(old.svg, concept);
    const status = statusFor(checks, null);
    console.log(`${concept.id}: ${old.status} -> ${status} (${checks.errors.length} error(s))`);
    updated.push({ ...old, checks, status, validationRetries: old.validationRetries, generatedAt: old.generatedAt });
  }
  const archived = await archiveResults(existing.results);
  console.log(`previous results archived to ${archived}`);
  await saveResults(updated);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
