import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { ConceptDefinition, ValidationChecks } from '../types/index.js';

/**
 * Programmatic SVG validation.
 *
 * Structural checks (XML validity, viewBox, title, labels, animation, educational terms)
 * run on the XML tree. Geometry checks (bounds, collisions) need a browser for getBBox();
 * see browserGeometry.ts. Those are merged in by the generator when Playwright is available.
 */

export const VIEWBOX = { x: 0, y: 0, width: 800, height: 500 } as const;
export const REGIONS = {
  header: { x1: 35, y1: 15, x2: 755, y2: 100 },
  diagram: { x1: 35, y1: 115, x2: 450, y2: 450 },
  explanation: { x1: 480, y1: 115, x2: 755, y2: 450 },
  footer: { x1: 35, y1: 460, x2: 755, y2: 490 },
} as const;

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
  textNodeName: '#text',
  trimValues: true,
});

export interface FlatElement {
  tag: string;
  attrs: Record<string, string>;
  text: string;
  path: string[];
}

/** Walks the preserveOrder tree into a flat list of elements with their text content. */
function flatten(nodes: unknown[], path: string[] = []): FlatElement[] {
  const out: FlatElement[] = [];
  for (const raw of nodes) {
    const node = raw as Node;
    for (const key of Object.keys(node)) {
      if (key === '#text' || key === ':@') continue;
      const children = (node[key] as unknown[]) ?? [];
      const rawAttrs = (node[':@'] as Record<string, string> | undefined) ?? {};
      const attrs: Record<string, string> = {};
      for (const [name, value] of Object.entries(rawAttrs)) attrs[name.replace(/^@_/, '')] = String(value);
      const text = children
        .map((c) => (typeof (c as Node)['#text'] === 'string' ? ((c as Node)['#text'] as string) : ''))
        .join(' ')
        .trim();
      out.push({ tag: key, attrs, text, path: [...path, key] });
      out.push(...flatten(children, [...path, key]));
    }
  }
  return out;
}

export interface SvgCheckInput {
  svg: string;
  concept: ConceptDefinition;
}

export interface SvgStructure {
  elements: FlatElement[];
  root: FlatElement | undefined;
}

/** Parses the SVG. Returns the structure, or an error string if the XML is malformed. */
export function parseSvg(svg: string): { structure?: SvgStructure; error?: string } {
  const verdict = XMLValidator.validate(svg);
  if (verdict !== true) return { error: `Malformed XML: ${verdict.err.msg} (line ${verdict.err.line})` };
  const tree = parser.parse(svg) as unknown[];
  const elements = flatten(tree);
  const root = elements.find((e) => e.path.length === 1);
  return { structure: { elements, root } };
}

function visibleText(elements: FlatElement[]): FlatElement[] {
  return elements.filter((e) => {
    if (e.tag !== 'text') return false;
    if (!e.text) return false;
    if (e.attrs.display === 'none' || e.attrs.visibility === 'hidden') return false;
    if (e.attrs.opacity === '0') return false;
    if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(e.attrs.style ?? '')) return false;
    return true;
  });
}

/** Checks 1, 3, 4, 5 and 6 run on the XML alone. Bounds and collisions are added by the browser step. */
export function validateStructure({ svg, concept }: SvgCheckInput): ValidationChecks {
  const errors: string[] = [];
  const checks: ValidationChecks = {
    validSvg: false,
    insideViewBox: false,
    hasTitle: false,
    hasThreeLabels: false,
    hasAnimation: false,
    educationalContent: false,
    noLayoutCollisions: null,
    scientificAccuracy: null,
    errors,
  };

  // CHECK 1: XML and SVG structure
  const parsed = parseSvg(svg);
  if (!parsed.structure || !parsed.structure.root) {
    errors.push(parsed.error ?? 'Could not parse SVG root element.');
    return checks;
  }
  const { elements, root } = parsed.structure;
  if (root.tag !== 'svg') {
    errors.push(`Root element must be <svg>, found <${root.tag}>.`);
    return checks;
  }
  checks.validSvg = true;

  // CHECK 2: viewBox must match the required canvas exactly
  const vb = (root.attrs.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  const viewBoxOk =
    vb.length === 4 && vb[0] === VIEWBOX.x && vb[1] === VIEWBOX.y && vb[2] === VIEWBOX.width && vb[3] === VIEWBOX.height;
  if (!viewBoxOk) errors.push(`viewBox must be "0 0 800 500", found "${root.attrs.viewBox ?? 'none'}".`);
  const outOfBounds = outOfBoundsCount(elements);
  if (viewBoxOk && outOfBounds > 0) errors.push(`${outOfBounds} element(s) have declared coordinates outside the 800×500 canvas.`);
  // Attribute-only pass; the browser geometry check (browserGeometry.ts) refines this via mergeGeometry.
  checks.insideViewBox = viewBoxOk && outOfBounds === 0;

  // CHECK 3: meaningful title
  const titleEl = elements.find((e) => e.tag === 'title');
  const titleText = titleEl?.text ?? '';
  if (titleText.length >= 5) checks.hasTitle = true;
  else errors.push('A meaningful <title> (at least 5 characters) is required.');

  // CHECK 4: at least three visible, non-empty labels
  const labels = visibleText(elements);
  if (labels.length >= 3) checks.hasThreeLabels = true;
  else errors.push(`At least 3 visible text labels are required; found ${labels.length}.`);

  // CHECK 5: at least one CSS or SMIL animation targeting a diagram element
  const hasSmil = elements.some((e) => ['animate', 'animateTransform', 'animateMotion', 'set'].includes(e.tag));
  const hasCssAnim = /@keyframes\s+\w+/.test(svg) && /animation\s*:/.test(svg);
  checks.hasAnimation = hasSmil || hasCssAnim;
  if (!checks.hasAnimation) errors.push('At least one CSS or SMIL animation is required.');

  // CHECK 6: educational content, term-based per concept (context via the same visible text)
  const text = labels.map((l) => l.text.toLowerCase()).join(' | ') + ' | ' + titleText.toLowerCase();
  const missing = concept.requiredTerms.filter((term) => !text.includes(term.toLowerCase()));
  checks.educationalContent = missing.length === 0;
  if (missing.length) errors.push(`Missing required concept terms in labels: ${missing.join(', ')}.`);

  return checks;
}

/** Counts elements whose declared x/y/cx/cy coordinates fall outside the canvas. Rough: attribute-only. */
function outOfBoundsCount(elements: FlatElement[]): number {
  let count = 0;
  for (const e of elements) {
    if (e.tag === 'svg' || e.tag === 'title' || e.tag === 'style') continue;
    const x = Number(e.attrs.x ?? e.attrs.cx);
    const y = Number(e.attrs.y ?? e.attrs.cy);
    if (Number.isFinite(x) && (x < VIEWBOX.x || x > VIEWBOX.width)) count++;
    if (Number.isFinite(y) && (y < VIEWBOX.y || y > VIEWBOX.height)) count++;
  }
  return count;
}

/** Applies browser-measured geometry results onto the checks object. */
export function mergeGeometry(
  checks: ValidationChecks,
  geometry: { insideViewBox: boolean; noLayoutCollisions: boolean; errors: string[] } | null,
): ValidationChecks {
  if (!geometry) {
    checks.errors.push('Browser geometry check not run (Playwright unavailable): bounds and collisions unverified.');
    return checks;
  }
  checks.insideViewBox = checks.insideViewBox && geometry.insideViewBox;
  checks.noLayoutCollisions = geometry.noLayoutCollisions;
  checks.errors.push(...geometry.errors);
  return checks;
}

export function isPassing(checks: ValidationChecks): boolean {
  return (
    checks.validSvg &&
    checks.insideViewBox &&
    checks.hasTitle &&
    checks.hasThreeLabels &&
    checks.hasAnimation &&
    checks.educationalContent &&
    checks.noLayoutCollisions === true &&
    checks.scientificAccuracy === true
  );
}
