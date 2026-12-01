import { describe, expect, it } from 'vitest';
import {
  ONBOARDING_STORAGE_KEY,
  isReturningPlayer,
  loadOnboardingProgress,
  markMatchPlayed,
  markTutorialCompleted,
} from '../onboarding';

function createMockStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function createThrowingStorage(errorName: 'SecurityError' | 'QuotaExceededError' = 'SecurityError'): Storage {
  const err = new DOMException(`Storage blocked (${errorName})`, errorName);
  return {
    get length(): number {
      throw err;
    },
    clear() {
      throw err;
    },
    getItem() {
      throw err;
    },
    key() {
      throw err;
    },
    removeItem() {
      throw err;
    },
    setItem() {
      throw err;
    },
  };
}

describe('onboarding persistence (src/storage/onboarding.ts)', () => {
  it('returns default progress for empty storage without mutating storage', () => {
    const storage = createMockStorage();
    const progress = loadOnboardingProgress(storage);
    expect(progress).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: false,
    });
    expect(isReturningPlayer(progress)).toBe(false);
    expect(storage.getItem(ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('marks tutorial completed and flips isReturningPlayer to true', () => {
    const storage = createMockStorage();
    const updated = markTutorialCompleted(storage);
    expect(updated).toEqual({
      tutorialCompleted: true,
      hasPlayedMatch: false,
    });
    expect(isReturningPlayer(updated)).toBe(true);
    expect(loadOnboardingProgress(storage)).toEqual(updated);
  });

  it('marks match played and merges without clobbering tutorialCompleted', () => {
    const storage = createMockStorage();
    markTutorialCompleted(storage);
    const merged = markMatchPlayed(storage);
    expect(merged).toEqual({
      tutorialCompleted: true,
      hasPlayedMatch: true,
    });
    expect(loadOnboardingProgress(storage)).toEqual({
      tutorialCompleted: true,
      hasPlayedMatch: true,
    });
  });

  it('preserves hasPlayedMatch when markTutorialCompleted runs afterwards', () => {
    const storage = createMockStorage();
    const afterMatch = markMatchPlayed(storage);
    expect(afterMatch).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: true,
    });
    expect(isReturningPlayer(afterMatch)).toBe(true);

    const afterTutorial = markTutorialCompleted(storage);
    expect(afterTutorial).toEqual({
      tutorialCompleted: true,
      hasPlayedMatch: true,
    });
    expect(loadOnboardingProgress(storage)).toEqual(afterTutorial);
  });

  it('recovers safely from corrupt JSON, non-object JSON, and wrong property types', () => {
    const corrupt = createMockStorage({ [ONBOARDING_STORAGE_KEY]: '{not valid json' });
    expect(loadOnboardingProgress(corrupt)).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: false,
    });

    const arrayJson = createMockStorage({ [ONBOARDING_STORAGE_KEY]: '[true, true]' });
    expect(loadOnboardingProgress(arrayJson)).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: false,
    });

    const wrongTypes = createMockStorage({
      [ONBOARDING_STORAGE_KEY]: JSON.stringify({
        tutorialCompleted: 'yes',
        hasPlayedMatch: 1,
      }),
    });
    expect(loadOnboardingProgress(wrongTypes)).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: false,
    });
  });

  it('never throws when storage is null, undefined (Node SSR), SecurityError, or QuotaExceededError', () => {
    expect(() => loadOnboardingProgress(undefined)).not.toThrow();
    expect(() => loadOnboardingProgress(null)).not.toThrow();
    expect(loadOnboardingProgress(null)).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: false,
    });

    const blocked = createThrowingStorage('SecurityError');
    expect(() => loadOnboardingProgress(blocked)).not.toThrow();
    expect(markTutorialCompleted(blocked)).toEqual({
      tutorialCompleted: true,
      hasPlayedMatch: false,
    });

    const full = createThrowingStorage('QuotaExceededError');
    expect(markMatchPlayed(full)).toEqual({
      tutorialCompleted: false,
      hasPlayedMatch: true,
    });
  });
});
