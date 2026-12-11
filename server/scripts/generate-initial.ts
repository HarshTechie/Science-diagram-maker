/**
 * Generates all five concepts once and writes data/results.json.
 * Run locally with GEMINI_API_KEY set: `npm run generate:initial`.
 * Refuses to run without a key, so no placeholder results can be written.
 */
import { CONCEPTS } from '../src/config/concepts.js';
import { env } from '../src/config/env.js';
import { generateDiagram } from '../src/services/svgGenerator.js';
import { saveResults } from '../src/services/resultsStore.js';
import { logger } from '../src/utils/logger.js';

async function main(): Promise<void> {
  if (!env.geminiApiKey) {
    console.error('GEMINI_API_KEY is not set. Refusing to generate: no placeholder results will be written.');
    process.exit(1);
  }
  const results = [];
  for (const concept of CONCEPTS) {
    logger.info('initial', 'generating', { concept: concept.id });
    results.push(await generateDiagram(concept));
  }
  await saveResults(results);
  const passed = results.filter((r) => r.status === 'passed').length;
  logger.info('initial', 'saved results.json', { total: results.length, passed });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
