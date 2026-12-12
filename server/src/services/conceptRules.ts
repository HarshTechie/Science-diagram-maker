import type { ConceptDefinition } from '../types/index.js';
import { parseSvg, type FlatElement } from './svgValidator.js';

/**
 * Concept-specific scientific checks (CHECK 6, beyond term matching).
 *
 * Each rule reads numbers from the SVG itself and tests a relationship the diagram must
 * show. A rule that cannot find the geometry it needs FAILS with a message; it never passes
 * by default. Rules are deliberately narrow: they catch clear errors, not every mistake.
 */

export interface ScienceResult {
  passed: boolean;
  errors: string[];
  /** Human-readable list of the rules that were executed, for the report. */
  rulesRun: string[];
}

type Point = { x: number; y: number };

function num(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function texts(elements: FlatElement[]): { text: string; x?: number; y?: number }[] {
  return elements
    .filter((e) => e.tag === 'text' && e.text)
    .map((e) => ({ text: e.text.replace(/\s+/g, ' ').trim(), x: num(e.attrs.x), y: num(e.attrs.y) }));
}

/** Points from a polygon/polyline/path (absolute M/L/Z commands only). */
function polygonPoints(e: FlatElement): Point[] {
  if (e.tag === 'polygon' || e.tag === 'polyline') {
    const nums = (e.attrs.points ?? '').trim().split(/[\s,]+/).map(Number);
    const out: Point[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i], y: nums[i + 1] });
    return out;
  }
  if (e.tag === 'path') {
    const d = e.attrs.d ?? '';
    const pts: Point[] = [];
    for (const m of d.matchAll(/([ML])\s*(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)/g)) {
      pts.push({ x: Number(m[2]), y: Number(m[3]) });
    }
    return pts;
  }
  return [];
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Pythagoras: the diagram must contain a right-angled triangle whose sides obey a² + b² = c². */
function checkPythagoras(elements: FlatElement[]): ScienceResult {
  const rulesRun = ['A right-angled triangle exists with a² + b² = c² (within 3%)'];
  const errors: string[] = [];
  const candidates = elements.map(polygonPoints).filter((p) => p.length >= 3);
  let found = false;
  for (const pts of candidates) {
    const tri = pts.slice(0, 3);
    if (dist(tri[0], tri[1]) < 1 || dist(tri[1], tri[2]) < 1 || dist(tri[0], tri[2]) < 1) continue;
    const sides = [dist(tri[0], tri[1]), dist(tri[1], tri[2]), dist(tri[0], tri[2])].sort((a, b) => a - b);
    const [a, b, c] = sides;
    if (Math.abs(a * a + b * b - c * c) / (c * c) <= 0.03) {
      found = true;
      break;
    }
  }
  if (!found) errors.push('No right-angled triangle with a² + b² = c² (within 3%) could be measured in the diagram.');
  return { passed: found, errors, rulesRun };
}

/** Circle: a line through the centre of length 2r (diameter), and a radius from the centre to the edge. */
function checkCircle(elements: FlatElement[]): ScienceResult {
  const rulesRun = [
    'A circle exists',
    'A diameter line passes through the centre and has length 2r (within 2%)',
    'A radius runs from the centre to the circumference (length r, within 2%)',
  ];
  const errors: string[] = [];
  const circle = elements.find((e) => e.tag === 'circle' && num(e.attrs.r) !== undefined);
  if (!circle) return { passed: false, errors: ['No <circle> element found.'], rulesRun };
  const cx = num(circle.attrs.cx) ?? 0;
  const cy = num(circle.attrs.cy) ?? 0;
  const r = num(circle.attrs.r) ?? 0;
  const centre = { x: cx, y: cy };

  const lines = elements.filter((e) => e.tag === 'line');
  const segLen = (l: FlatElement) =>
    Math.hypot((num(l.attrs.x2) ?? 0) - (num(l.attrs.x1) ?? 0), (num(l.attrs.y2) ?? 0) - (num(l.attrs.y1) ?? 0));
  const hasDiameter = lines.some((l) => {
    const mid = {
      x: ((num(l.attrs.x1) ?? 0) + (num(l.attrs.x2) ?? 0)) / 2,
      y: ((num(l.attrs.y1) ?? 0) + (num(l.attrs.y2) ?? 0)) / 2,
    };
    return dist(mid, centre) <= 2 && Math.abs(segLen(l) - 2 * r) <= 0.02 * 2 * r;
  });
  if (!hasDiameter) errors.push('No diameter line passing through the centre with length 2r was found.');

  const hasRadius = lines.some((l) => {
    const start = { x: num(l.attrs.x1) ?? 0, y: num(l.attrs.y1) ?? 0 };
    const end = { x: num(l.attrs.x2) ?? 0, y: num(l.attrs.y2) ?? 0 };
    const fromCentre = dist(start, centre) <= 2 ? end : dist(end, centre) <= 2 ? start : null;
    return fromCentre !== null && Math.abs(dist(fromCentre, centre) - r) <= 0.02 * r;
  });
  if (!hasRadius) errors.push('No radius line running from the centre to the circumference was found.');

  return { passed: errors.length === 0, errors, rulesRun };
}

/** Series circuit: one current value everywhere, and component voltages sum to the cell voltage. */
function checkSeriesCircuit(elements: FlatElement[]): ScienceResult {
  const rulesRun = [
    'All current labels (I = x A) have the same value',
    'Component voltages sum to the cell voltage (within 0.05 V)',
    'At least two current labels and two component voltages are present',
  ];
  const errors: string[] = [];
  const labels = texts(elements).map((t) => t.text);

  // Current values are every number that follows "=" and precedes "A", e.g. "I₁ = 0.5 A" or "I = I₁ = 0.5 A".
  const currents = labels.flatMap((t) => [...t.matchAll(/=\s*(\d+(?:\.\d+)?)\s*A\b/g)].map((m) => Number(m[1])));
  if (currents.length < 2) errors.push(`Found ${currents.length} current value(s); at least 2 (I = x A) are required.`);
  else if (new Set(currents).size > 1) errors.push(`Current values disagree: ${currents.join(', ')} A. In a series circuit they must be equal.`);

  // Voltages: a component voltage is a label of the form "V₁ = 3.0 V" (or "V = 3 V"). The cell is labelled with "cell" or "battery".
  const volts = labels.map((t) => ({ t, v: /(\d+(?:\.\d+)?)\s*V\b/.exec(t) }));
  const cell = volts.find((x) => /cell|battery/i.test(x.t) && x.v);
  // Accepted forms: "V₁ = 3.0 V" or a named component such as "Lamp 1 (3 V)".
  const components = labels
    .map((t) => /^V[₀-₉\d_]*\s*=\s*(\d+(?:\.\d+)?)\s*V$/.exec(t) ?? /^(?:lamp|bulb|resistor|component)\b[^()]*\((\d+(?:\.\d+)?)\s*V\)$/i.exec(t))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]));
  if (!cell) errors.push('The cell or battery voltage (e.g. "Cell (6 V)") is missing.');
  if (components.length < 2) errors.push(`Found ${components.length} component voltage(s); at least 2 are required.`);
  if (cell && components.length >= 2) {
    const total = components.reduce((a, b) => a + b, 0);
    const cellV = Number(cell.v![1]);
    if (Math.abs(total - cellV) > 0.05) {
      errors.push(`Component voltages sum to ${total} V but the cell is ${cellV} V; in a series circuit they must match.`);
    }
  }
  return { passed: errors.length === 0, errors, rulesRun };
}

/** States of matter: particle spacing must increase from solid to liquid to gas. */
function checkStatesOfMatter(elements: FlatElement[]): ScienceResult {
  const rulesRun = [
    'Each state (Solid, Liquid, Gas) has at least 5 particles',
    'Mean nearest-neighbour spacing: solid and liquid within 25% of each other (both close-packed), liquid below gas, and gas at least 1.8× solid',
  ];
  const errors: string[] = [];
  const labelFor = (name: string) =>
    texts(elements).find((t) => t.text.toLowerCase() === name && t.x !== undefined);
  const anchors = ['solid', 'liquid', 'gas'].map((n) => ({ name: n, label: labelFor(n) }));
  if (anchors.some((a) => !a.label)) {
    return { passed: false, errors: ['Labels "Solid", "Liquid" and "Gas" are required above their particle models.'], rulesRun };
  }

  const particles = elements
    .filter((e) => e.tag === 'circle' && num(e.attrs.r) !== undefined)
    .map((e) => ({ x: num(e.attrs.cx) ?? 0, y: num(e.attrs.cy) ?? 0 }));
  const groups: Record<string, Point[]> = { solid: [], liquid: [], gas: [] };
  for (const p of particles) {
    let best = anchors[0];
    for (const a of anchors) {
      if (Math.abs(p.x - (a.label!.x ?? 0)) < Math.abs(p.x - (best.label!.x ?? 0))) best = a;
    }
    groups[best.name].push(p);
  }

  const meanNearest = (pts: Point[]): number => {
    if (pts.length < 2) return 0;
    const sum = pts.reduce((acc, p, i) => {
      let min = Infinity;
      pts.forEach((q, j) => {
        if (i !== j) min = Math.min(min, dist(p, q));
      });
      return acc + min;
    }, 0);
    return sum / pts.length;
  };

  for (const name of ['solid', 'liquid', 'gas'] as const) {
    if (groups[name].length < 5) errors.push(`${name} has ${groups[name].length} particle(s); at least 5 are required.`);
  }
  if (errors.length === 0) {
    const s = meanNearest(groups.solid);
    const l = meanNearest(groups.liquid);
    const g = meanNearest(groups.gas);
    // Solids and liquids are both close-packed, so their spacing is similar. Gases are far apart.
    if (!(Math.abs(s - l) <= 0.25 * s && l < g)) errors.push(`Particle spacing must be solid ≈ liquid < gas (measured ${s.toFixed(1)}, ${l.toFixed(1)}, ${g.toFixed(1)}).`);
    if (g < 1.8 * s) errors.push(`Gas particles must be far apart: gas spacing ${g.toFixed(1)} is less than 1.8× solid spacing ${s.toFixed(1)}.`);
  }
  return { passed: errors.length === 0, errors, rulesRun };
}

/** Photosynthesis: inputs and outputs must be distinguishable by label. Term presence is checked elsewhere. */
function checkPhotosynthesis(elements: FlatElement[]): ScienceResult {
  const rulesRun = ['Labels state at least one input and one output (in / out, or arrows labelled)'];
  const labels = texts(elements).map((t) => t.text.toLowerCase()).join(' | ');
  const hasInput = /\b(in|input|enters|taken in|absorbed|uptake)\b/.test(labels);
  const hasOutput = /\b(out|output|leaves|released|produced|made)\b/.test(labels);
  const errors: string[] = [];
  if (!hasInput) errors.push('No input (e.g. "in", "enters", "taken in") is labelled.');
  if (!hasOutput) errors.push('No output (e.g. "out", "leaves", "released") is labelled.');
  return { passed: errors.length === 0, errors, rulesRun };
}

const RULES: Record<ConceptDefinition['id'], (elements: FlatElement[]) => ScienceResult> = {
  pythagoras: checkPythagoras,
  circle: checkCircle,
  'series-circuit': checkSeriesCircuit,
  photosynthesis: checkPhotosynthesis,
  'states-of-matter': checkStatesOfMatter,
};

/** Runs the concept's scientific rules on the SVG. Unparseable input fails with a clear message. */
export function checkScience(svg: string, concept: ConceptDefinition): ScienceResult {
  const parsed = parseSvg(svg);
  if (!parsed.structure) {
    return { passed: false, errors: ['SVG could not be parsed for scientific checks.'], rulesRun: [] };
  }
  return RULES[concept.id](parsed.structure.elements);
}
