import 'dotenv/config';

/** Origins that are always allowed, so local development keeps working against any backend. */
const DEV_ORIGINS = ['http://localhost:5173'];

function toNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return value !== undefined && value.trim() !== '' && Number.isFinite(parsed) ? parsed : fallback;
}

/** Normalises an origin for comparison: trimmed, lower-case scheme/host, no trailing slash. */
export function normaliseOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

/** CORS_ORIGIN may hold one origin or a comma-separated list. Empty entries are ignored. */
export function parseOrigins(value: string | undefined): string[] {
  const configured = (value ?? '').split(',').map(normaliseOrigin).filter(Boolean);
  return [...new Set([...DEV_ORIGINS, ...configured])];
}

/**
 * Express "trust proxy" setting. Render (and Cloudflare in front of it) forward requests, so the
 * client IP is in X-Forwarded-For. Without this, every visitor shares one rate-limit bucket.
 * Accepts a hop count ("1"), "false", or any value Express understands.
 */
function parseTrustProxy(value: string | undefined): number | boolean | string {
  if (value === undefined || value.trim() === '') return 1;
  if (value === 'false') return false;
  if (value === 'true') return true;
  const asNumber = Number(value);
  return Number.isInteger(asNumber) ? asNumber : value;
}

/** All environment configuration, read once. Missing secrets are reported at call time, not at boot. */
export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: toNumber(process.env.PORT, 8080),
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  geminiTimeoutMs: toNumber(process.env.GEMINI_TIMEOUT_MS, 60_000),
  /** Raw CORS_ORIGIN value, kept for logging. */
  corsOrigin: process.env.CORS_ORIGIN ?? '',
  /** Every origin allowed to call the API: localhost:5173 plus CORS_ORIGIN entries. */
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  rateLimitPerMinute: toNumber(process.env.RATE_LIMIT_PER_MINUTE, 30),
  generateRateLimitPerHour: toNumber(process.env.GENERATE_RATE_LIMIT_PER_HOUR, 20),
};
