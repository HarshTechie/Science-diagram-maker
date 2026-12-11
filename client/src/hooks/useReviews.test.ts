import { describe, it, expect, beforeEach } from 'vitest';
import { applyReview, readReviews, writeReviews, REVIEWS_KEY } from './useReviews';

describe('review persistence', () => {
  beforeEach(() => window.localStorage.clear());

  it('stores a decision and note per concept and restores it after a reload', () => {
    const next = applyReview({}, 'pythagoras', 'approved', '  Diagram looks correct  ', new Date('2026-01-01T00:00:00Z'));
    writeReviews(next);
    const restored = readReviews();
    expect(restored.pythagoras).toEqual({
      conceptId: 'pythagoras',
      decision: 'approved',
      note: 'Diagram looks correct',
      reviewedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('allows changing an earlier decision without touching other concepts', () => {
    let map = applyReview({}, 'circle', 'approved', '');
    map = applyReview(map, 'photosynthesis', 'rejected', 'Sun arrow missing');
    map = applyReview(map, 'circle', 'rejected', '');
    expect(map.circle?.decision).toBe('rejected');
    expect(map.photosynthesis?.decision).toBe('rejected');
    expect(map.photosynthesis?.note).toBe('Sun arrow missing');
  });

  it('handles empty notes', () => {
    const map = applyReview({}, 'states-of-matter', 'approved', '   ');
    expect(map['states-of-matter']?.note).toBe('');
  });

  it('recovers from corrupt stored JSON', () => {
    window.localStorage.setItem(REVIEWS_KEY, '{not json');
    expect(readReviews()).toEqual({});
  });
});
