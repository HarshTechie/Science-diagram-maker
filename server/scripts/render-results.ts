/**
 * Renders every saved SVG to PNG in server/review/ for visual inspection.
 * Usage: npm run render:results
 */
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { RESULTS_PATH } from '../src/services/resultsStore.js';

const outDir = path.resolve(path.dirname(RESULTS_PATH), '../review');

async function main(): Promise<void> {
  const file = JSON.parse(await readFile(RESULTS_PATH, 'utf8')) as { results: { id: string; svg: string | null }[] };
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    for (const r of file.results) {
      if (!r.svg) continue;
      await page.setContent(`<html><body style="margin:0">${r.svg}</body></html>`);
      await page.screenshot({ path: path.join(outDir, `${r.id}.png`) });
      console.log(`rendered ${r.id}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
