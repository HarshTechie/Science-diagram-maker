import 'dotenv/config';

/** All environment configuration, read once. Missing secrets are reported at call time, not at boot. */
export const env = {
  port: Number(process.env.PORT ?? 8080),
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS ?? 60_000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 30),
  generateRateLimitPerHour: Number(process.env.GENERATE_RATE_LIMIT_PER_HOUR ?? 20),
};
