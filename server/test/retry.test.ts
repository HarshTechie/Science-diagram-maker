import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApiRetry, backoffDelayMs, isRetryable, MAX_API_RETRIES } from '../src/services/retryHandler.js';
import { estimateCostUSD } from '../src/services/costCalculator.js';

function httpError(status: number, retryAfterMs?: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status, retryAfterMs });
}

const noSleep = async () => {};

test('429 is retried up to three times then reported', async () => {
  let calls = 0;
  const outcome = await withApiRetry(
    async () => {
      calls++;
      throw httpError(429);
    },
    { sleep: noSleep, random: () => 0 },
  );
  assert.equal(calls, MAX_API_RETRIES + 1);
  assert.equal(outcome.apiRetries, MAX_API_RETRIES);
  assert.equal(outcome.value, undefined);
  assert.match(outcome.error!.message, /429/);
});

test('503 then success returns the value with one API retry', async () => {
  let calls = 0;
  const outcome = await withApiRetry(
    async () => {
      calls++;
      if (calls === 1) throw httpError(503);
      return 'ok';
    },
    { sleep: noSleep, random: () => 0 },
  );
  assert.equal(outcome.value, 'ok');
  assert.equal(outcome.apiRetries, 1);
});

test('non-retryable 400 is not retried', async () => {
  let calls = 0;
  const outcome = await withApiRetry(
    async () => {
      calls++;
      throw httpError(400);
    },
    { sleep: noSleep },
  );
  assert.equal(calls, 1);
  assert.equal(outcome.apiRetries, 0);
});

test('network errors are retryable', async () => {
  assert.equal(isRetryable({ message: 'fetch failed' }), true);
  assert.equal(isRetryable({ message: 'socket ECONNRESET' }), true);
  assert.equal(isRetryable({ status: 400, message: 'bad request' }), false);
});

test('backoff grows exponentially, is jittered, and honours Retry-After', () => {
  assert.equal(backoffDelayMs(0, undefined, () => 1), 1000);
  assert.equal(backoffDelayMs(1, undefined, () => 1), 2000);
  assert.equal(backoffDelayMs(2, undefined, () => 1), 4000);
  assert.equal(backoffDelayMs(2, undefined, () => 0.5), 2000);
  assert.equal(backoffDelayMs(0, 7000, () => 0), 7000);
});

test('cost is zero with unknown pricing, never a guessed figure', () => {
  const cost = estimateCostUSD('gemini-unknown-model', 1000, 1000);
  assert.deepEqual(cost, { costUSD: 0, pricingKnown: false });
});
