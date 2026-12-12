import { describe, expect, it } from 'vitest';
import { apiUrl, resolveApiBase } from './api';

const RENDER = 'https://science-diagram-maker-9u90.onrender.com';

describe('resolveApiBase', () => {
  it('is empty when unset, so development uses the Vite proxy', () => {
    expect(resolveApiBase(undefined)).toBe('');
    expect(resolveApiBase('   ')).toBe('');
  });

  it('keeps a clean origin unchanged', () => {
    expect(resolveApiBase(RENDER)).toBe(RENDER);
  });

  it('strips trailing slashes and a trailing /api', () => {
    expect(resolveApiBase(`${RENDER}/`)).toBe(RENDER);
    expect(resolveApiBase(`${RENDER}//`)).toBe(RENDER);
    expect(resolveApiBase(`${RENDER}/api`)).toBe(RENDER);
    expect(resolveApiBase(`${RENDER}/api/`)).toBe(RENDER);
    expect(resolveApiBase(` ${RENDER} `)).toBe(RENDER);
  });

  it('adds https:// when the scheme is missing', () => {
    expect(resolveApiBase('science-diagram-maker-9u90.onrender.com')).toBe(RENDER);
  });
});

describe('apiUrl', () => {
  it('produces exactly one /api/ prefix and no double slashes', () => {
    expect(apiUrl('/results', RENDER)).toBe(`${RENDER}/api/results`);
    expect(apiUrl('concepts', RENDER)).toBe(`${RENDER}/api/concepts`);
    expect(apiUrl('/results', '')).toBe('/api/results');
  });
});
