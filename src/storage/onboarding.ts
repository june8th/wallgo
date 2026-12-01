import { safeGetItem, safeSetItem } from './safeStorage';

export const ONBOARDING_STORAGE_KEY = 'wallgo_onboarding_v1';

export interface OnboardingProgress {
  tutorialCompleted: boolean;
  hasPlayedMatch: boolean;
}

const DEFAULT_PROGRESS: OnboardingProgress = {
  tutorialCompleted: false,
  hasPlayedMatch: false,
};

export function isReturningPlayer(progress: OnboardingProgress): boolean {
  return progress.tutorialCompleted || progress.hasPlayedMatch;
}

export function loadOnboardingProgress(
  storage?: Storage | null,
): OnboardingProgress {
  const raw = safeGetItem(ONBOARDING_STORAGE_KEY, storage);
  if (!raw) {
    return { ...DEFAULT_PROGRESS };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_PROGRESS };
    }
    const obj = parsed as Partial<OnboardingProgress>;
    return {
      tutorialCompleted: obj.tutorialCompleted === true,
      hasPlayedMatch: obj.hasPlayedMatch === true,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function markTutorialCompleted(
  storage?: Storage | null,
): OnboardingProgress {
  const current = loadOnboardingProgress(storage);
  const next: OnboardingProgress = {
    ...current,
    tutorialCompleted: true,
  };
  safeSetItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next), storage);
  return next;
}

export function markMatchPlayed(
  storage?: Storage | null,
): OnboardingProgress {
  const current = loadOnboardingProgress(storage);
  const next: OnboardingProgress = {
    ...current,
    hasPlayedMatch: true,
  };
  safeSetItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next), storage);
  return next;
}
