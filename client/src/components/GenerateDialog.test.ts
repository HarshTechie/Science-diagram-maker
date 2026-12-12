import { describe, it, expect } from 'vitest';
import { friendlyError } from './GenerateDialog';

describe('friendlyError', () => {
  it('names the free-tier quota when Gemini reports RESOURCE_EXHAUSTED', () => {
    const raw = '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"You exceeded your current quota"}}';
    expect(friendlyError(raw)).toMatch(/free-tier quota is exhausted/);
  });

  it('uses the message from a JSON error body for other failures', () => {
    expect(friendlyError('{"error":{"code":400,"message":"Bad model name"}}')).toBe('Bad model name');
  });

  it('passes plain text through and handles a missing error', () => {
    expect(friendlyError('network down')).toBe('network down');
    expect(friendlyError(undefined)).toMatch(/unknown error/);
  });
});
