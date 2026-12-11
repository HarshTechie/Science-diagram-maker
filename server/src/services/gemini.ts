import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import type { TokenUsage } from '../types/index.js';

/**
 * Thin wrapper around the official Google GenAI SDK. Server-side only: the API key never
 * leaves this process. The model ID comes from GEMINI_MODEL and must be checked against
 * the live model list before use (see README).
 */
export interface GeminiCallResult {
  text: string;
  usage: TokenUsage;
  model: string;
}

export class GeminiConfigError extends Error {}

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!env.geminiApiKey) {
    throw new GeminiConfigError('GEMINI_API_KEY is not configured on the server.');
  }
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}

/** Sends one prompt and returns the text plus Gemini's own usage metadata. Never estimates tokens. */
export async function generateText(prompt: string): Promise<GeminiCallResult> {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: env.geminiModel,
    contents: prompt,
    config: { abortSignal: AbortSignal.timeout(env.geminiTimeoutMs) },
  });
  const usage = response.usageMetadata;
  if (!usage || typeof usage.promptTokenCount !== 'number' || typeof usage.candidatesTokenCount !== 'number') {
    throw new Error('Gemini response did not include usage metadata; refusing to estimate token counts.');
  }
  return {
    text: response.text ?? '',
    usage: {
      inputTokens: usage.promptTokenCount,
      outputTokens: usage.candidatesTokenCount,
    },
    model: env.geminiModel,
  };
}
