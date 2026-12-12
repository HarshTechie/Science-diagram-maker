import type { ConceptDefinition, AttemptRecord, DiagramResult, ValidationChecks } from '../types/index.js';
import { env } from '../config/env.js';
import { generateText } from './gemini.js';
import { withApiRetry } from './retryHandler.js';
import { estimateCostUSD } from './costCalculator.js';
import { isPassing, mergeGeometry, validateStructure } from './svgValidator.js';
import { measureGeometry } from './browserGeometry.js';
import { checkScience } from './conceptRules.js';
import { logger } from '../utils/logger.js';

/** Validation retries: one retry after a failed validation, so at most two generation attempts. */
export const MAX_VALIDATION_ATTEMPTS = 2;

const VISUAL_STYLE = `Style: professionally illustrated British GCSE science textbook.
White or warm off-white background. Restrained palette (black/dark grey text, one or two muted accents).
Precise geometry, thin consistent outlines (stroke-width 1.5 to 2). Clear sans-serif labels, font-size at least 14.
No gradients, glows, shadows, neon colours, 3D effects, decorative cards or random shapes.
Animation: subtle and meaningful only, via one <style> block with @keyframes and a prefers-reduced-motion media query that disables it.`;

const LAYOUT = `Canvas: <svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">.
Header region x 35-755, y 15-100 (title and subtitle only).
Diagram region x 35-450, y 115-450 (all diagram geometry must stay here).
Explanation region x 480-755, y 115-450 (short worked explanation text only).
Footer region x 35-755, y 460-490 (footer note only).
Keep at least 20px between major elements. Labels must sit next to the object they name.
Every element must be fully inside 0 0 800 500. Include a <title> element with a meaningful title.
Text rules: font-size 14 to 16 for labels, 13 for explanation lines. Explanation text must be split into short lines of at most 32 characters, each as its own <text> element with x between 480 and 755 and y between 130 and 440. Title text sits at x=35 and must fit within 720px width: keep the title under 40 characters and the subtitle under 70 characters. Never place a text element at y above 100 unless it is the title or subtitle, and never below 490 unless it is the footer. Label positions must be computed from the object they name (for example, a label placed 12px outside the midpoint of the side it names).`;

/** Builds the full prompt. Validation feedback is appended only on the retry attempt. */
export function buildPrompt(concept: ConceptDefinition, feedback: string[] = []): string {
  const retry = feedback.length
    ? `\n\nYOUR PREVIOUS ATTEMPT FAILED VALIDATION. Fix every issue below and return a complete corrected SVG:\n- ${feedback.join('\n- ')}`
    : '';
  return `You are an illustrator producing one educational SVG diagram.

Concept: ${concept.name} (${concept.subject})
Explanation to reflect accurately: ${concept.explanation}
Diagram requirements: ${concept.diagramBrief}${concept.promptHints ? `\nConcept layout notes: ${concept.promptHints}` : ''}

${VISUAL_STYLE}

${LAYOUT}

Output rules: the SVG must be strict XML (escape every ampersand as &amp; and use no unescaped < or > in text). Return ONLY the SVG document, starting with <svg and ending with </svg>. No markdown, no code fences, no commentary.${retry}`;
}

/**
 * Repairs one known model mistake: an attribute written inside another attribute's value, as in
 * text-anchor="middle font-weight="bold"". The intended attributes are recovered, nothing else changes.
 */
export function repairNestedAttributes(svg: string): string {
  return svg.replace(/<[^>]*>/g, (tag) =>
    tag.replace(/([\w-]+)="([^"<>\s]*)\s+([\w-]+)="([^"<>]*)""/g, (_match, name: string, value: string, nested: string, nestedValue: string) => {
      // If the tag already has the nested attribute, the nested copy is a duplicate: drop it.
      const alreadyPresent = new RegExp(`\\s${nested}="`).test(tag.replace(/[\w-]+="[^"<>\s]*\s+[\w-]+="[^"<>]*""/, ''));
      return alreadyPresent ? `${name}="${value}"` : `${name}="${value}" ${nested}="${nestedValue}"`;
    }),
  );
}

/** Pulls the SVG out of a model reply. Returns null if no complete <svg>…</svg> document exists. */
export function extractSvg(text: string): string | null {
  const unfenced = text
    .replace(/```(?:svg|xml)?/gi, '')
    // Repair bare ampersands (not already an entity) so the XML parses. The content is unchanged.
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  const start = unfenced.indexOf('<svg');
  const end = unfenced.lastIndexOf('</svg>');
  if (start === -1 || end === -1 || end < start) return null;
  return repairNestedAttributes(unfenced.slice(start, end + '</svg>'.length).trim());
}

/** Full validation of one SVG: structure, concept science, then browser geometry when available. */
export async function validateSvg(svg: string, concept: ConceptDefinition): Promise<ValidationChecks> {
  const structural = validateStructure({ svg, concept });
  if (!structural.validSvg) return structural;
  const science = checkScience(svg, concept);
  structural.scientificAccuracy = science.passed;
  structural.errors.push(...science.errors);
  const geometry = await measureGeometry(svg, concept);
  return mergeGeometry(structural, geometry);
}

/** Status for a finished attempt: passed only when every applicable check passed. */
export function statusFor(checks: ValidationChecks | null, error: string | null): DiagramResult['status'] {
  if (error) return 'error';
  return checks !== null && isPassing(checks) ? 'passed' : 'failed';
}

/**
 * Generates one concept's diagram: up to two validation attempts, each with its own
 * API-level retries. Returns the full record, including failures. Never silently accepts invalid SVG.
 */
export async function generateDiagram(concept: ConceptDefinition): Promise<DiagramResult> {
  const attempts: AttemptRecord[] = [];
  let feedback: string[] = [];
  let totalIn = 0;
  let totalOut = 0;
  let totalApiRetries = 0;
  let model = env.geminiModel;
  let lastChecks: ValidationChecks | null = null;
  let lastSvg: string | null = null;
  let finalError: string | undefined;

  for (let attempt = 1; attempt <= MAX_VALIDATION_ATTEMPTS; attempt++) {
    const prompt = buildPrompt(concept, feedback);
    const api = await withApiRetry(() => generateText(prompt));
    if (!api.value) {
      finalError = api.error?.message ?? 'Gemini request failed.';
      attempts.push({ attempt, apiRetries: api.apiRetries, inputTokens: 0, outputTokens: 0, checks: null, error: finalError });
      totalApiRetries += api.apiRetries;
      break; // An API failure is not a validation failure; do not spend the validation retry on it.
    }

    model = api.value.model;
    totalIn += api.value.usage.inputTokens;
    totalOut += api.value.usage.outputTokens;
    totalApiRetries += api.apiRetries;

    const svg = extractSvg(api.value.text);
    if (!svg) {
      lastChecks = {
        validSvg: false, insideViewBox: false, hasTitle: false, hasThreeLabels: false, hasAnimation: false,
        educationalContent: false, noLayoutCollisions: null, scientificAccuracy: null,
        errors: ['Model reply did not contain a complete <svg>…</svg> document.'],
      };
    } else {
      lastSvg = svg;
      lastChecks = await validateSvg(svg, concept);
    }

    attempts.push({
      attempt,
      apiRetries: api.apiRetries,
      inputTokens: api.value.usage.inputTokens,
      outputTokens: api.value.usage.outputTokens,
      checks: lastChecks,
    });
    logger.info('generate', 'attempt finished', { concept: concept.id, attempt, passed: isPassing(lastChecks) });

    if (isPassing(lastChecks)) break;
    feedback = lastChecks.errors;
  }

  const passed = lastChecks !== null && isPassing(lastChecks);
  const cost = estimateCostUSD(model, totalIn, totalOut);
  return {
    id: concept.id,
    concept: concept.name,
    subject: concept.subject,
    svg: lastSvg, // saved even when it failed, so reviewers can see why it was rejected
    model,
    inputTokens: totalIn,
    outputTokens: totalOut,
    estimatedCostUSD: cost.costUSD,
    validationRetries: Math.max(0, attempts.length - 1),
    apiRetries: totalApiRetries,
    checks: lastChecks,
    attempts,
    status: finalError ? 'error' : passed ? 'passed' : 'failed',
    error: finalError,
    generatedAt: new Date().toISOString(),
  };
}
