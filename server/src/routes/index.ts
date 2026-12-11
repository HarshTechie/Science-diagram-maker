import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { CONCEPTS, findConcept } from '../config/concepts.js';
import { env } from '../config/env.js';
import { loadResults } from '../services/resultsStore.js';
import { generateDiagram } from '../services/svgGenerator.js';
import { GeminiConfigError } from '../services/gemini.js';
import { HttpError } from '../middleware/errors.js';

export const router = Router();

const generateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: env.generateRateLimitPerHour,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many generation requests. Try again later.' },
});

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', model: env.geminiModel, geminiKeyConfigured: Boolean(env.geminiApiKey) });
});

router.get('/concepts', (_req, res) => {
  res.json({ concepts: CONCEPTS.map(({ id, name, subject }) => ({ id, name, subject })) });
});

/** Reads the committed results file. Never calls Gemini. */
router.get('/results', async (_req, res, next) => {
  try {
    res.json(await loadResults());
  } catch (error) {
    next(error);
  }
});

router.post('/generate', generateLimiter, async (req, res, next) => {
  try {
    const conceptId = typeof req.body?.conceptId === 'string' ? req.body.conceptId : '';
    const concept = findConcept(conceptId);
    if (!concept) throw new HttpError(400, `Unknown conceptId. Use one of: ${CONCEPTS.map((c) => c.id).join(', ')}.`);
    if (!env.geminiApiKey) throw new HttpError(503, 'Gemini is not configured on the server (GEMINI_API_KEY missing).');
    const result = await generateDiagram(concept);
    res.json({ result });
  } catch (error) {
    if (error instanceof GeminiConfigError) return next(new HttpError(503, error.message));
    next(error);
  }
});
