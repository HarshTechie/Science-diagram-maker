import express from 'express';
import cors, { type CorsOptions } from 'cors';
import rateLimit from 'express-rate-limit';
import { env, normaliseOrigin } from './config/env.js';
import { router } from './routes/index.js';
import { errorHandler } from './middleware/errors.js';
import { logger } from './utils/logger.js';

const app = express();

app.disable('x-powered-by');
// Render/Cloudflare forward requests; this makes req.ip (and so rate limiting) per client.
app.set('trust proxy', env.trustProxy);

const allowedOrigins = new Set(env.corsOrigins);

/**
 * The only CORS middleware. It runs before every route, answers OPTIONS preflights itself,
 * and logs rejected origins so a misconfigured CORS_ORIGIN is visible in the Render logs.
 * Requests with no Origin header (curl, health checks, same-origin) are allowed.
 * No credentials are used, so no cookies are shared across origins.
 */
const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(normaliseOrigin(origin))) return callback(null, true);
    logger.warn('cors', 'origin rejected', { origin, allowed: [...allowedOrigins] });
    // Not an error: the response simply carries no CORS headers, so the browser blocks it.
    return callback(null, false);
  },
  // The client uses GET (results, concepts, health) and POST (generate) with a JSON body.
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  optionsSuccessStatus: 204,
  maxAge: 600,
};

app.use(cors(corsOptions));

app.use(express.json({ limit: '16kb' }));

app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: env.rateLimitPerMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  }),
);

app.use('/api', router);

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use((req, res) => {
  // Logged so a wrong client base URL (e.g. /api/api/results or //api/results) shows up in the logs.
  logger.warn('http', 'route not found', { method: req.method, path: req.originalUrl });
  res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
});

app.use(errorHandler);

app.listen(env.port, '0.0.0.0', () => {
  logger.info('server', 'listening', {
    host: '0.0.0.0',
    port: env.port,
    nodeEnv: env.nodeEnv,
    model: env.geminiModel,
    geminiKeyConfigured: Boolean(env.geminiApiKey),
    corsOrigins: [...allowedOrigins],
    trustProxy: env.trustProxy,
  });
  if (!env.corsOrigin) {
    logger.warn('server', 'CORS_ORIGIN is not set; only http://localhost:5173 may call the API from a browser');
  }
});

export { app };
