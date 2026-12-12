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
    promptHints:
      'Place each side label 12px outside its side, perpendicular to the side, so no label sits on a line or square outline. Use a 3-4-5 triangle with legs 90px and 120px, with squares drawn outward from each side.',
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
    promptHints:
      'Draw one rectangular loop of straight wires between x 90 and 410, y 150 and 370. Put the cell on the left wire, with its label outside the loop. Put two lamps (a circle with a cross inside) on the top and bottom wires. Keep every lamp label at least 12px from any wire. Use the exact labels "Cell (6 V)", "Lamp 1 (3 V)" and "Lamp 2 (3 V)", and current labels "I = 0.5 A" at four points around the loop. Show conventional current as a single arrow on the top wire, pointing from positive to negative. Every attribute value must be in double quotes, and the XML must be well formed.',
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
    promptHints: 'EXACT LAYOUT (800x500 canvas). Header: title at y 45 and subtitle at y 70 only. The single divider line is at y=104 from x 35 to x 755; no other shape may sit above y=104. Diagram region: x 35 to 450, y 115 to 450. Footer: y 460 to 490, text only. Explanation column x 480 to 755 is reserved for text only, with no lines or shapes. PLANT: leaf ellipse centred at (250, 230) with rx 70 and ry 45; stem from (250, 275) down to (250, 380); roots as short paths from (250, 380) ending at y 430 or above; dashed soil line at y 370 from x 120 to x 380. The whole plant must fit inside x 120 to 380 and y 180 to 430. ARROWS (straight lines; each ends at the leaf or roots and crosses no label): sunlight arrow from (80, 150) to (200, 200) labelled "Light in"; carbon dioxide arrow from (80, 240) to (175, 240) labelled "Carbon dioxide in"; water arrow from (110, 410) to (235, 400) labelled "Water in"; oxygen arrow from (320, 200) to (400, 170) labelled "Oxygen out"; glucose arrow from (320, 260) to (400, 290) labelled "Glucose made". LABEL SPACE: "(sunlight energy)" goes in empty space at x 40 to 200, y 125 to 140, above the sunlight arrow and touching no line. "(from soil)" goes in empty space at x 40 to 150, y 395 to 410, left of the roots and touching no line. "Chlorophyll" label at x 300 to 390, y 320, beside the leaf and touching no vein. Keep at least 12px between any label and any line or path. No label may sit on a path. Do not draw any background card, panel or soil box.',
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
    promptHints:
      'Draw three equal containers side by side, each a rectangle of about 110 x 230px. In the solid, particles form a regular lattice filling the bottom. In the liquid, particles fill the bottom of the container in an irregular, close arrangement with a LEVEL flat upper surface (not a pyramid or heap). In the gas, particles are scattered widely through the whole container, with short motion lines. Keep particle radius about 8px and all particles inside their container.',
  },
] as const;

export function findConcept(id: string): ConceptDefinition | undefined {
  return CONCEPTS.find((concept) => concept.id === id);
}