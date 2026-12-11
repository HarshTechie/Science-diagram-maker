import type { ConceptDefinition } from '../types/index.js';

/**
 * Single source of truth for the five required concepts.
 * Both the Gemini prompt builder and the educational validator read from here.
 */
export const CONCEPTS: readonly ConceptDefinition[] = [
  {
    id: 'pythagoras',
    name: "Pythagoras' theorem",
    subject: 'Mathematics',
    explanation:
      'In a right-angled triangle, the longest side is called the hypotenuse. The square of the hypotenuse is equal to the sum of the squares of the other two sides: a² + b² = c².',
    diagramBrief:
      'A geometrically accurate 3-4-5 right-angled triangle with a right-angle marker, squares drawn on all three sides, sides labelled a, b and c (c = hypotenuse), and a worked example 3² + 4² = 5² = 25.',
    requiredTerms: ['hypotenuse', 'right-angled', 'a² + b² = c²'],
  },
  {
    id: 'circle',
    name: 'Parts of a circle',
    subject: 'Mathematics',
    explanation:
      'A circle has a centre. The radius is the distance from the centre to the edge. The diameter goes across the circle through the centre and is twice the radius. The circumference is the distance around the circle.',
    diagramBrief:
      'An accurate circle with a marked centre, a radius from centre to circumference, a diameter passing through the centre, the circumference marked along the boundary, and a note that diameter = 2 × radius.',
    requiredTerms: ['centre', 'radius', 'diameter', 'circumference'],
  },
  {
    id: 'series-circuit',
    name: 'Series circuit',
    subject: 'Physics',
    explanation:
      'In a series circuit there is only one loop. The current is the same everywhere in the loop. The voltage of the cell is shared between the components.',
    diagramBrief:
      'A single closed loop containing a cell and several lamps or resistors in series, with correct circuit symbols, a conventional current arrow (positive to negative), current labels showing the same value at several points, and voltage labels showing the cell voltage shared across components.',
    requiredTerms: ['series', 'current', 'voltage', 'cell'],
  },
  {
    id: 'photosynthesis',
    name: 'Photosynthesis',
    subject: 'Biology',
    explanation:
      'Plants take in carbon dioxide and water. They use light energy, absorbed by chlorophyll, to make glucose and oxygen.',
    diagramBrief:
      'A simple plant with a leaf: sunlight arrow entering the leaf, carbon dioxide entering the leaf, water entering through the roots, oxygen leaving, glucose produced, and chlorophyll labelled. Inputs and outputs use distinct labels or arrow styles.',
    requiredTerms: ['carbon dioxide', 'water', 'light', 'chlorophyll', 'glucose', 'oxygen'],
  },
  {
    id: 'states-of-matter',
    name: 'States of matter',
    subject: 'Chemistry',
    explanation:
      'In a solid the particles are close together and vibrate in place. In a liquid they are close but move past each other. In a gas they are far apart and move fast.',
    diagramBrief:
      'Three separated particle models labelled Solid, Liquid and Gas. Solid: ordered, closely packed particles with small vibrations. Liquid: closely packed, irregular particles with movement. Gas: widely spaced particles with faster movement. Animate particle movement subtly.',
    requiredTerms: ['solid', 'liquid', 'gas', 'particles'],
  },
] as const;

export function findConcept(id: string): ConceptDefinition | undefined {
  return CONCEPTS.find((concept) => concept.id === id);
}
