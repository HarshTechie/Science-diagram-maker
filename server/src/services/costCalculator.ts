/**
 * Cost calculation.
 *
 * Prices are USD per 1 million tokens for the configured model. The table is a
 * placeholder that MUST be verified against https://ai.google.dev/gemini-api/docs/pricing
 * before results are reported. An unknown model yields `null` rather than a guessed price,
 * and the caller records 0 with a note that pricing is unverified.
 */
export interface ModelPricing {
  inputPerMillionUSD: number;
  outputPerMillionUSD: number;
  pricingDate: string;
}

export const PRICING_TABLE: Record<string, ModelPricing> = {
  // Free tier usage is recorded as zero cost. Paid-tier rates are left unset until verified.
  // Add entries here only from the official pricing page, with the date you checked.
};

export function estimateCostUSD(
  model: string,
  inputTokens: number,
  outputTokens: number,
): { costUSD: number | null; pricingKnown: boolean } {
  const pricing = PRICING_TABLE[model];
  // Unverified pricing is reported as null (unavailable), never as 0.
  if (!pricing) return { costUSD: null, pricingKnown: false };
  const cost =
    (inputTokens / 1_000_000) * pricing.inputPerMillionUSD +
    (outputTokens / 1_000_000) * pricing.outputPerMillionUSD;
  return { costUSD: Number(cost.toFixed(6)), pricingKnown: true };
}
