import { useCallback, useEffect, useState } from 'react';
import type { ConceptId, Review, ReviewDecision } from '../types';

/** localStorage key. Reviews are browser-specific and are not shared between reviewers. */
export const REVIEWS_KEY = 'sdm.reviews.v1';

export type ReviewMap = Partial<Record<ConceptId, Review>>;

export function readReviews(storage: Storage = window.localStorage): ReviewMap {
  try {
    const raw = storage.getItem(REVIEWS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as ReviewMap) : {};
  } catch {
    // Corrupt JSON should not break the dashboard; start clean instead.
    return {};
  }
}

export function writeReviews(map: ReviewMap, storage: Storage = window.localStorage): void {
  storage.setItem(REVIEWS_KEY, JSON.stringify(map));
}

/** Pure update: returns a new map with one concept's decision and note. Used by the hook and tests. */
export function applyReview(
  map: ReviewMap,
  conceptId: ConceptId,
  decision: ReviewDecision | null,
  note: string,
  now: Date = new Date(),
): ReviewMap {
  return {
    ...map,
    [conceptId]: { conceptId, decision, note: note.trim(), reviewedAt: now.toISOString() },
  };
}

/** Saves immediately on each change so a refresh never loses a decision. */
export function useReviews() {
  const [reviews, setReviews] = useState<ReviewMap>(() => readReviews());

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === REVIEWS_KEY) setReviews(readReviews());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const save = useCallback((conceptId: ConceptId, decision: ReviewDecision | null, note: string) => {
    setReviews((current) => {
      const next = applyReview(current, conceptId, decision, note);
      writeReviews(next);
      return next;
    });
  }, []);

  return { reviews, save };
}
