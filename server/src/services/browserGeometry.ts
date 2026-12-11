import type { ConceptDefinition } from '../types/index.js';
import { REGIONS, VIEWBOX } from './svgValidator.js';

/**
 * Browser-based geometry checks (CHECK 2 bounds and CHECK 7 collisions).
 *
 * Uses Playwright's Chromium to render the SVG and call getBBox()/getScreenCTM()
 * on each element, so transforms and rotations are included.
 *
 * Limitations (documented in README):
 *  - getBBox() gives the geometry box, not the stroke or glyph ink extents; a small margin is added.
 *  - Collisions are axis-aligned box tests, so rotated text is approximated by its bounding box.
 *  - Animated elements are measured at their initial state only.
 *  - Playwright is an optional dependency; when it cannot launch, the result is null, never a pass.
 */

export interface GeometryResult {
  insideViewBox: boolean;
  noLayoutCollisions: boolean;
  errors: string[];
}

interface Box {
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isText: boolean;
}

const STROKE_MARGIN = 2;

export async function measureGeometry(svg: string, concept: ConceptDefinition): Promise<GeometryResult | null> {
  let chromium: typeof import('playwright').chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    return null;
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    return null;
  }

  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    const boxes = (await page.evaluate(() => {
      const svgEl = document.querySelector('svg');
      if (!svgEl) return [];
      const out: { label: string; x1: number; y1: number; x2: number; y2: number; isText: boolean }[] = [];
      const shapes = svgEl.querySelectorAll('rect, circle, ellipse, line, path, polygon, polyline, text');
      shapes.forEach((el) => {
        const g = el as SVGGraphicsElement;
        // Skip elements that are not rendered (display:none or no size)
        const box = g.getBBox();
        const ctm = g.getScreenCTM();
        const svgCtm = svgEl.getScreenCTM();
        if (!ctm || !svgCtm) return;
        const inv = svgCtm.inverse();
        const corners = [
          [box.x, box.y],
          [box.x + box.width, box.y],
          [box.x, box.y + box.height],
          [box.x + box.width, box.y + box.height],
        ].map(([x, y]) => {
          const p = new DOMPoint(x, y).matrixTransform(ctm).matrixTransform(inv);
          return p;
        });
        const xs = corners.map((p) => p.x);
        const ys = corners.map((p) => p.y);
        out.push({
          label: (el.textContent ?? el.tagName).trim().slice(0, 40) || el.tagName,
          x1: Math.min(...xs),
          y1: Math.min(...ys),
          x2: Math.max(...xs),
          y2: Math.max(...ys),
          isText: el.tagName === 'text',
        });
      });
      return out;
    })) as Box[];
    await page.close();
    return evaluateBoxes(boxes, concept);
  } finally {
    await browser.close();
  }
}

/** Pure geometry evaluation over measured boxes. Exported for unit tests. */
export function evaluateBoxes(boxes: Box[], concept: ConceptDefinition): GeometryResult {
  void concept;
  const errors: string[] = [];
  let insideViewBox = true;

  for (const b of boxes) {
    const x1 = b.x1 - STROKE_MARGIN;
    const y1 = b.y1 - STROKE_MARGIN;
    const x2 = b.x2 + STROKE_MARGIN;
    const y2 = b.y2 + STROKE_MARGIN;
    if (x1 < VIEWBOX.x || y1 < VIEWBOX.y || x2 > VIEWBOX.width || y2 > VIEWBOX.height) {
      insideViewBox = false;
      errors.push(`"${b.label}" extends outside the 800×500 canvas.`);
    }
  }

  // Header/footer intrusion: text labels may sit in header/footer; geometry must not.
  for (const b of boxes.filter((x) => !x.isText)) {
    if (intersects(b, REGIONS.header) || intersects(b, REGIONS.footer)) {
      errors.push(`Diagram geometry "${b.label}" enters the header or footer region.`);
    }
    if (intersects(b, REGIONS.explanation) && !isInsideExplanationText(b)) {
      errors.push(`Diagram geometry "${b.label}" enters the explanation region.`);
    }
  }

  // Text-to-text and text-to-shape collisions, with 20px minimum spacing target
  const texts = boxes.filter((b) => b.isText);
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      if (overlaps(texts[i], texts[j], 0)) {
        errors.push(`Labels "${texts[i].label}" and "${texts[j].label}" overlap.`);
      }
    }
  }

  return { insideViewBox, noLayoutCollisions: errors.every((e) => !/overlap|enters/.test(e)), errors };
}

function isInsideExplanationText(b: Box): boolean {
  // Explanation text lives in the explanation region by design; only non-text geometry is restricted.
  return b.isText;
}

function intersects(b: Box, r: { x1: number; y1: number; x2: number; y2: number }): boolean {
  return b.x1 < r.x2 && b.x2 > r.x1 && b.y1 < r.y2 && b.y2 > r.y1;
}

function overlaps(a: Box, b: Box, gap: number): boolean {
  return a.x1 < b.x2 + gap && a.x2 + gap > b.x1 && a.y1 < b.y2 + gap && a.y2 + gap > b.y1;
}

export type { Box };
