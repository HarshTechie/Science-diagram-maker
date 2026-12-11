import type { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Centralised error handler. Returns a JSON error body and never leaks stack traces. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  logger.error('http', 'unhandled error', { message: err instanceof Error ? err.message : String(err) });
  res.status(500).json({ error: 'Internal server error.' });
}
