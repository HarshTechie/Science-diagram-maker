// Mirrors server/src/types/index.ts. Kept as a plain copy so the client builds without the server.

export type ConceptId = 'pythagoras' | 'circle' | 'series-circuit' | 'photosynthesis' | 'states-of-matter';

export interface ConceptSummary {
  id: ConceptId;
  name: string;
  subject: string;
}

export interface ValidationChecks {
  validSvg: boolean;
  insideViewBox: boolean;
  hasTitle: boolean;
  hasThreeLabels: boolean;
  hasAnimation: boolean;
  educationalContent: boolean;
  noLayoutCollisions: boolean | null;
  scientificAccuracy: boolean | null;
  errors: string[];
}

export interface AttemptRecord {
  attempt: number;
  apiRetries: number;
  inputTokens: number;
  outputTokens: number;
  checks: ValidationChecks | null;
  error?: string;
}

export interface DiagramResult {
  id: ConceptId;
  concept: string;
  subject: string;
  svg: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUSD: number | null;
  validationRetries: number;
  apiRetries: number;
  checks: ValidationChecks | null;
  attempts: AttemptRecord[];
  status: 'passed' | 'failed' | 'error';
  error?: string;
  generatedAt: string;
}

export interface ResultsFile {
  generatedAt: string | null;
  note: string;
  results: DiagramResult[];
}

export type ReviewDecision = 'approved' | 'rejected';

/** Stored per concept in localStorage. */
export interface Review {
  conceptId: ConceptId;
  decision: ReviewDecision | null;
  note: string;
  reviewedAt: string;
}
