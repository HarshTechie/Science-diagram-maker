import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { router } from './routes/index.js';
import { errorHandler } from './middleware/errors.js';
import { logger } from './utils/logger.js';

const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: env.corsOrigin, methods: ['GET', 'POST'] }));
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
app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errorHandler);

app.listen(env.port, () => {
  logger.info('server', 'listening', { port: env.port, model: env.geminiModel, corsOrigin: env.corsOrigin });
});

export { app };
