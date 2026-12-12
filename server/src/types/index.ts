export type ConceptId = 'pythagoras' | 'circle' | 'series-circuit' | 'photosynthesis' | 'states-of-matter';

export interface ConceptDefinition {
  id: ConceptId;
  name: string;
  subject: string;
  explanation: string;
  diagramBrief: string;
  requiredTerms: string[];
  /** Concept-specific layout guidance appended to the prompt. */
  promptHints?: string;
}

/** The validation report. Each check is true only if it was actually run and passed. */
export interface ValidationChecks {
  validSvg: boolean;
  insideViewBox: boolean;
  hasTitle: boolean;
  hasThreeLabels: boolean;
  hasAnimation: boolean;
  educationalContent: boolean;
  noLayoutCollisions: boolean | null; // null = not run (browser check unavailable)
  scientificAccuracy: boolean | null; // concept-specific rules; null = not run
  errors: string[];
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export type GenerationStatus = 'passed' | 'failed' | 'error';

export interface DiagramResult {
  id: ConceptId;
  concept: string;
  subject: string;
  svg: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** null when pricing for the model has not been verified. Never a guessed or zero figure. */
  estimatedCostUSD: number | null;
  validationRetries: number;
  apiRetries: number;
  checks: ValidationChecks | null;
  attempts: AttemptRecord[];
  status: GenerationStatus;
  error?: string;
  generatedAt: string;
}

export interface AttemptRecord {
  attempt: number;
  apiRetries: number;
  inputTokens: number;
  outputTokens: number;
  checks: ValidationChecks | null;
  error?: string;
}

export interface ResultsFile {
  /** Null until a real generation run has been performed. Never filled with mock data. */
  generatedAt: string | null;
  note: string;
  results: DiagramResult[];
}
