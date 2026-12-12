import type { ConceptDefinition } from '../types/index.js';
import { REGIONS, VIEWBOX } from './svgValidator.js';

/**
 * Browser-based geometry checks (CHECK 2 bounds and CHECK 7 collisions).
 *
 * Chromium renders the SVG. For every drawn element we measure in SVG user space:
 *  - text: its bounding box (getBBox, transformed to user space);
 *  - other shapes: sampled points along their outline (lines, circles, paths, rect edges),
 *    so a label that sits on a stroke is detected, while a label inside a filled
 *    square is not treated as a collision.
 *
 * Limitations (also in README):
 *  - Text boxes are axis-aligned, so rotated text is approximated by its box.
 *  - Outline sampling is every ~3 user units, so a stroke can clip a corner of a label
 *    without being detected.
 *  - Animated elements are measured at their initial state only.
 *  - If Chromium cannot launch, measureGeometry returns null and the check is NOT RUN.
 */

export interface Box {
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isText: boolean;
}

export interface Point {
  label: string;
  x: number;
  y: number;
}

export interface GeometryResult {
  insideViewBox: boolean;
  noLayoutCollisions: boolean;
  errors: string[];
}

const STROKE_MARGIN = 2;
const SAMPLE_SPACING = 3;

export async function measureGeometry(
  svg: string,
  concept: ConceptDefinition,
): Promise<GeometryResult | null> {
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
    const measured = await runMeasurement(page);
    await page.close();
    return evaluateGeometry(measured.boxes, measured.points, concept);
  } finally {
    await browser.close();
  }
}

/**
 * Measurement code that runs inside the browser page. It is kept as plain JavaScript text:
 * TypeScript transpilation adds helpers (such as __name) that do not exist in the page.
 */
const MEASURE_SOURCE = String.raw`
  const root = document.querySelector('svg');
  if (!root) return { boxes: [], points: [] };
  const boxes = [];
  const points = [];
  const toUser = (el, x, y) => {
    const ctm = el.getCTM();
    return ctm ? new DOMPoint(x, y).matrixTransform(ctm) : new DOMPoint(x, y);
  };
  const sampleSegment = (x1, y1, x2, y2, spacing, push) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(len / spacing));
    for (let i = 0; i <= n; i++) push(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n);
  };
  root.querySelectorAll('rect, circle, ellipse, line, path, polygon, polyline, text').forEach((el) => {
    // Marker, clip and pattern definitions are not drawn in place, so they are not diagram content.
    if (el.closest('defs, marker, clipPath, symbol, pattern, mask')) return;
    const label = ((el.textContent || el.tagName).trim().slice(0, 40)) || el.tagName;
    const bb = el.getBBox();
    if (el.tagName === 'rect' && bb.width >= 800 && bb.height >= 500) return;
    const corners = [
      [bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height],
    ].map(([x, y]) => toUser(el, x, y));
    boxes.push({
      label,
      x1: Math.min(...corners.map((p) => p.x)),
      y1: Math.min(...corners.map((p) => p.y)),
      x2: Math.max(...corners.map((p) => p.x)),
      y2: Math.max(...corners.map((p) => p.y)),
      isText: el.tagName === 'text',
    });
    if (el.tagName === 'text') return;
    const push = (x, y) => {
      const p = toUser(el, x, y);
      points.push({ label, x: p.x, y: p.y });
    };
    if (el.tagName === 'line') {
      sampleSegment(el.x1.baseVal.value, el.y1.baseVal.value, el.x2.baseVal.value, el.y2.baseVal.value, spacing, push);
    } else if (el.tagName === 'circle' || el.tagName === 'ellipse') {
      const cx = Number(el.getAttribute('cx') || 0);
      const cy = Number(el.getAttribute('cy') || 0);
      const rx = Number(el.getAttribute('rx') || el.getAttribute('r') || 0);
      const ry = Number(el.getAttribute('ry') || el.getAttribute('r') || 0);
      const steps = Math.max(24, Math.ceil((2 * Math.PI * Math.max(rx, ry)) / spacing));
      for (let i = 0; i < steps; i++) {
        const t = (2 * Math.PI * i) / steps;
        push(cx + rx * Math.cos(t), cy + ry * Math.sin(t));
      }
    } else if (el.tagName === 'rect') {
      const x = bb.x, y = bb.y, w = bb.width, h = bb.height;
      sampleSegment(x, y, x + w, y, spacing, push);
      sampleSegment(x + w, y, x + w, y + h, spacing, push);
      sampleSegment(x + w, y + h, x, y + h, spacing, push);
      sampleSegment(x, y + h, x, y, spacing, push);
    } else if (typeof el.getTotalLength === 'function') {
      const total = el.getTotalLength();
      const n = Math.min(4000, Math.max(2, Math.ceil(total / spacing)));
      for (let i = 0; i <= n; i++) {
        const p = el.getPointAtLength((total * i) / n);
        push(p.x, p.y);
      }
    }
  });
  return { boxes, points };
`;

async function runMeasurement(page: import('playwright').Page): Promise<{ boxes: Box[]; points: Point[] }> {
  return (await page.evaluate(
    ({ source, spacing }: { source: string; spacing: number }) =>
      new Function('spacing', source)(spacing) as { boxes: Box[]; points: Point[] },
    { source: MEASURE_SOURCE, spacing: SAMPLE_SPACING },
  )) as { boxes: Box[]; points: Point[] };
}

/** Pure evaluation over measured data. Exported for unit tests. */
export function evaluateGeometry(boxes: Box[], points: Point[], concept: ConceptDefinition): GeometryResult {
  void concept;
  const errors: string[] = [];
  let insideViewBox = true;

  for (const b of boxes) {
    if (
      b.x1 - STROKE_MARGIN < VIEWBOX.x ||
      b.y1 - STROKE_MARGIN < VIEWBOX.y ||
      b.x2 + STROKE_MARGIN > VIEWBOX.width ||
      b.y2 + STROKE_MARGIN > VIEWBOX.height
    ) {
      insideViewBox = false;
      errors.push(`"${b.label}" extends outside the 800×500 canvas.`);
    }
  }

  // Non-text geometry must stay out of the header, footer and explanation regions.
  for (const b of boxes.filter((x) => !x.isText)) {
    if (intersects(b, REGIONS.header) || intersects(b, REGIONS.footer)) {
      errors.push(`Diagram geometry "${b.label}" enters the header or footer region.`);
    }
    if (intersects(b, REGIONS.explanation)) {
      errors.push(`Diagram geometry "${b.label}" enters the explanation region.`);
    }
  }

  // Text against text.
  const texts = boxes.filter((b) => b.isText);
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      if (overlaps(texts[i], texts[j])) {
        errors.push(`Labels "${texts[i].label}" and "${texts[j].label}" overlap.`);
      }
    }
  }

  // Text against outlines: a label sitting on a line, circle or path is a collision.
  const reported = new Set<string>();
  for (const t of texts) {
    for (const p of points) {
      if (p.x > t.x1 + 1 && p.x < t.x2 - 1 && p.y > t.y1 + 1 && p.y < t.y2 - 1) {
        const key = `${t.label}|${p.label}`;
        if (!reported.has(key)) {
          reported.add(key);
          errors.push(`Label "${t.label}" sits on top of "${p.label}".`);
        }
        break;
      }
    }
  }

  const noLayoutCollisions = errors.every((e) => !/overlap|enters|sits on top/.test(e));
  return { insideViewBox, noLayoutCollisions, errors };
}

function intersects(b: Box, r: { x1: number; y1: number; x2: number; y2: number }): boolean {
  return b.x1 < r.x2 && b.x2 > r.x1 && b.y1 < r.y2 && b.y2 > r.y1;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}
