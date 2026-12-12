import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findConcept } from '../src/config/concepts.js';
import { validateStructure, isPassing } from '../src/services/svgValidator.js';
import { extractSvg } from '../src/services/svgGenerator.js';
import { evaluateGeometry } from '../src/services/browserGeometry.js';

const pythagoras = findConcept('pythagoras')!;

const anim = `<style>@keyframes pulse{from{opacity:.4}to{opacity:1}} .a{animation:pulse 2s ease-in-out infinite} @media (prefers-reduced-motion: reduce){.a{animation:none}}</style>`;

function svgDoc(opts: { title?: string; viewBox?: string; body?: string; extra?: string } = {}): string {
  const title = opts.title ?? 'Pythagoras theorem: 3-4-5 triangle with squares on each side';
  const viewBox = opts.viewBox ?? '0 0 800 500';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="${viewBox}">
  <title>${title}</title>${anim}
  <g class="a">
    <text x="60" y="140">a = 3</text>
    <text x="200" y="300">b = 4</text>
    <text x="330" y="200">c = 5 hypotenuse</text>
    <text x="60" y="400">a² + b² = c²</text>
    <text x="60" y="420">right-angled triangle</text>
  </g>
  ${opts.body ?? '<polygon points="60,400 200,400 200,300" fill="none" stroke="#333"/>'}
  ${opts.extra ?? ''}
</svg>`;
}

test('valid SVG passes every structural check', () => {
  const checks = validateStructure({ svg: svgDoc(), concept: pythagoras });
  assert.equal(checks.validSvg, true);
  assert.equal(checks.insideViewBox, true);
  assert.equal(checks.hasTitle, true);
  assert.equal(checks.hasThreeLabels, true);
  assert.equal(checks.hasAnimation, true);
  assert.equal(checks.educationalContent, true);
  assert.equal(checks.noLayoutCollisions, null, 'collisions are not run without the browser step');
  assert.deepEqual(checks.errors, []);
});

test('malformed XML is rejected', () => {
  const checks = validateStructure({ svg: '<svg viewBox="0 0 800 500"><title>Broken title here</text></svg>', concept: pythagoras });
  assert.equal(checks.validSvg, false);
  assert.match(checks.errors[0], /Malformed XML/);
});

test('non-SVG root is rejected', () => {
  const checks = validateStructure({ svg: '<html><body>nope</body></html>', concept: pythagoras });
  assert.equal(checks.validSvg, false);
  assert.match(checks.errors[0], /Root element must be <svg>/);
});

test('missing title fails the title check', () => {
  const checks = validateStructure({ svg: svgDoc({ title: 'x' }), concept: pythagoras });
  assert.equal(checks.hasTitle, false);
  assert.equal(isPassing(checks), false);
});

test('fewer than three visible labels fails', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><title>Pythagoras theorem diagram</title>${anim}
    <text x="10" y="10">hypotenuse</text><text x="10" y="30" display="none">right-angled</text><text x="10" y="50"></text></svg>`;
  const checks = validateStructure({ svg, concept: pythagoras });
  assert.equal(checks.hasThreeLabels, false);
});

test('hidden labels do not count', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><title>Pythagoras theorem diagram</title>${anim}
    <text x="10" y="10" style="visibility:hidden">a</text><text x="10" y="30" opacity="0">b</text><text x="10" y="50">c hypotenuse</text></svg>`;
  assert.equal(validateStructure({ svg, concept: pythagoras }).hasThreeLabels, false);
});

test('missing animation fails the animation check', () => {
  const svg = svgDoc().replace(anim, '').replace(/class="a"/, '');
  const checks = validateStructure({ svg, concept: pythagoras });
  assert.equal(checks.hasAnimation, false);
});

test('SMIL animation is accepted', () => {
  const svg = svgDoc().replace('<g class="a">', '<g><circle cx="100" cy="100" r="5"><animate attributeName="r" from="5" to="8" dur="2s" repeatCount="indefinite"/></circle>');
  assert.equal(validateStructure({ svg, concept: pythagoras }).hasAnimation, true);
});

test('wrong viewBox fails', () => {
  const checks = validateStructure({ svg: svgDoc({ viewBox: '0 0 1000 500' }), concept: pythagoras });
  assert.equal(checks.insideViewBox, false);
});

test('elements with coordinates outside the canvas fail', () => {
  const checks = validateStructure({ svg: svgDoc({ extra: '<rect x="900" y="10" width="20" height="20"/>' }), concept: pythagoras });
  assert.equal(checks.insideViewBox, false);
});

test('conceptually incorrect diagram fails the educational check', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><title>Photosynthesis in a leaf with sunlight</title>${anim}
    <text x="60" y="140">sunlight</text><text x="200" y="300">chlorophyll</text><text x="330" y="200">glucose</text></svg>`;
  const checks = validateStructure({ svg, concept: pythagoras });
  assert.equal(checks.educationalContent, false);
  assert.match(checks.errors.join(' '), /Missing required concept terms/);
});

test('overlapping labels are detected by geometry evaluation', () => {
  const boxes = [
    { label: 'a = 3', x1: 100, y1: 100, x2: 140, y2: 116, isText: true },
    { label: 'b = 4', x1: 120, y1: 105, x2: 160, y2: 121, isText: true },
  ];
  const result = evaluateGeometry(boxes, [], pythagoras);
  assert.equal(result.noLayoutCollisions, false);
  assert.match(result.errors[0], /overlap/);
});

test('geometry outside the canvas is detected', () => {
  const result = evaluateGeometry([{ label: 'circle', x1: 700, y1: 300, x2: 820, y2: 400, isText: false }], [], pythagoras);
  assert.equal(result.insideViewBox, false);
});

test('geometry entering the header is detected', () => {
  const result = evaluateGeometry([{ label: 'square', x1: 200, y1: 50, x2: 300, y2: 150, isText: false }], [], pythagoras);
  assert.equal(result.noLayoutCollisions, false);
});

test('extractSvg strips code fences and commentary', () => {
  const reply = 'Here you go:\n```svg\n<svg viewBox="0 0 800 500"></svg>\n```\nThanks';
  assert.equal(extractSvg(reply), '<svg viewBox="0 0 800 500"></svg>');
});

test('extractSvg rejects truncated SVG', () => {
  assert.equal(extractSvg('<svg viewBox="0 0 800 500"><title>cut off'), null);
});
