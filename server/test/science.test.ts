import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findConcept } from '../src/config/concepts.js';
import { checkScience } from '../src/services/conceptRules.js';
import { evaluateGeometry, type Box, type Point } from '../src/services/browserGeometry.js';

const pyth = findConcept('pythagoras')!;
const circle = findConcept('circle')!;
const series = findConcept('series-circuit')!;
const states = findConcept('states-of-matter')!;

const wrap = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><title>Test diagram title</title>${body}</svg>`;

test('pythagoras: a 3-4-5 right triangle passes', () => {
  const svg = wrap('<polygon points="100,300 220,300 100,180"/>');
  assert.equal(checkScience(svg, pyth).passed, true);
});

test('pythagoras: a non-right triangle fails', () => {
  const svg = wrap('<polygon points="100,300 220,300 150,150"/>');
  assert.equal(checkScience(svg, pyth).passed, false);
});

test('circle: correct diameter and radius pass', () => {
  const svg = wrap('<circle cx="250" cy="250" r="100"/><line x1="150" y1="250" x2="350" y2="250"/><line x1="250" y1="250" x2="250" y2="150"/>');
  assert.equal(checkScience(svg, circle).passed, true);
});

test('circle: a diameter that does not pass through the centre fails', () => {
  const svg = wrap('<circle cx="250" cy="250" r="100"/><line x1="150" y1="200" x2="350" y2="200"/><line x1="250" y1="250" x2="250" y2="150"/>');
  const result = checkScience(svg, circle);
  assert.equal(result.passed, false);
  assert.match(result.errors.join(' '), /diameter/);
});

test('series circuit: equal currents and matching voltages pass', () => {
  const svg = wrap(
    '<text x="100" y="100">I = 0.5 A</text><text x="200" y="100">I = 0.5 A</text><text x="100" y="200">Cell (6 V)</text><text x="300" y="200">Lamp 1 (3 V)</text><text x="300" y="300">Lamp 2 (3 V)</text>',
  );
  assert.equal(checkScience(svg, series).passed, true);
});

test('series circuit: unequal currents fail', () => {
  const svg = wrap(
    '<text x="100" y="100">I = 0.5 A</text><text x="200" y="100">I = 0.2 A</text><text x="100" y="200">Cell (6 V)</text><text x="300" y="200">Lamp 1 (3 V)</text><text x="300" y="300">Lamp 2 (3 V)</text>',
  );
  const result = checkScience(svg, series);
  assert.equal(result.passed, false);
  assert.match(result.errors.join(' '), /disagree/);
});

test('series circuit: component voltages that do not sum to the cell fail', () => {
  const svg = wrap(
    '<text x="100" y="100">I = 0.5 A</text><text x="200" y="100">I = 0.5 A</text><text x="100" y="200">Cell (6 V)</text><text x="300" y="200">Lamp 1 (2 V)</text><text x="300" y="300">Lamp 2 (2 V)</text>',
  );
  assert.match(checkScience(svg, series).errors.join(' '), /sum to 4 V/);
});

test('states of matter: spacing increasing solid < liquid < gas passes', () => {
  const grid = (x0: number, step: number) =>
    Array.from({ length: 9 }, (_, i) => `<circle cx="${x0 + (i % 3) * step}" cy="${200 + Math.floor(i / 3) * step}" r="6"/>`).join('');
  const svg = wrap(
    `<text x="100" y="150">Solid</text><text x="250" y="150">Liquid</text><text x="400" y="150">Gas</text>` +
      grid(90, 12) + grid(240, 14) + grid(390, 40),
  );
  assert.equal(checkScience(svg, states).passed, true);
});

test('states of matter: gas packed as tightly as solid fails', () => {
  const grid = (x0: number, step: number) =>
    Array.from({ length: 9 }, (_, i) => `<circle cx="${x0 + (i % 3) * step}" cy="${200 + Math.floor(i / 3) * step}" r="6"/>`).join('');
  const svg = wrap(
    `<text x="100" y="150">Solid</text><text x="250" y="150">Liquid</text><text x="400" y="150">Gas</text>` +
      grid(90, 12) + grid(240, 14) + grid(390, 12),
  );
  assert.equal(checkScience(svg, states).passed, false);
});

test('label sitting on a stroke is a collision', () => {
  const boxes: Box[] = [{ label: 'Centre', x1: 100, y1: 95, x2: 140, y2: 110, isText: true }];
  const points: Point[] = [{ label: 'circle', x: 120, y: 102 }];
  const result = evaluateGeometry(boxes, points, pyth);
  assert.equal(result.noLayoutCollisions, false);
  assert.match(result.errors.join(' '), /sits on top of/);
});

test('label clear of every stroke is not a collision', () => {
  const boxes: Box[] = [{ label: 'Centre', x1: 100, y1: 95, x2: 140, y2: 110, isText: true }];
  const points: Point[] = [{ label: 'circle', x: 300, y: 300 }];
  assert.equal(evaluateGeometry(boxes, points, pyth).noLayoutCollisions, true);
});
