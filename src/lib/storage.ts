import type { Locale } from '../types/echo';

const LOCALE_KEY = 'guechoes:locale';
const COLORBLIND_KEY = 'guechoes:colorblind';
const DAILY_STORAGE_KEY = 'guechoes:daily:v1';
const MC_STATS_KEY = 'guechoes:stats:mc:v1';
const AC_STATS_KEY = 'guechoes:stats:ac:v1';
const SONATA_EASY_STATS_KEY = 'guechoes:stats:sonata:easy:v1';
const SONATA_HARD_STATS_KEY = 'guechoes:stats:sonata:hard:v1';

export type SonataDifficulty = 'easy' | 'hard';
export type DailyStatus = 'playing' | 'won' | 'gave-up';

export interface DailyRevealedHints {
  silhouette: boolean;
  nameClue: boolean;
}

export interface DailyRunState {
  date: string;
  targetId: string;
  guesses: string[];
  status: DailyStatus;
  revealedHints: DailyRevealedHints;
}

export interface DailyStorageV1 {
  version: 1;
  currentStreak: number;
  bestStreak: number;
  gamesPlayed: number;
  gamesWon: number;
  lastCompletedDate: string | null;
  lastWonDate: string | null;
  run: DailyRunState | null;
}

export interface StreakStats {
  bestStreak: number;
  lastStreak: number;
  gamesPlayed: number;
}

export interface SonataStats {
  bestStreak: number;
  bestScore: number;
  lastStreak: number;
  lastScore: number;
  gamesPlayed: number;
}

const DEFAULT_STREAK_STATS: StreakStats = {
  bestStreak: 0,
  lastStreak: 0,
  gamesPlayed: 0,
};

const DEFAULT_SONATA_STATS: SonataStats = {
  bestStreak: 0,
  bestScore: 0,
  lastStreak: 0,
  lastScore: 0,
  gamesPlayed: 0,
};

const DEFAULT_DAILY_STORAGE: DailyStorageV1 = {
  version: 1,
  currentStreak: 0,
  bestStreak: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  lastCompletedDate: null,
  lastWonDate: null,
  run: null,
};

function isValidDailyStatus(value: unknown): value is DailyStatus {
  return value === 'playing' || value === 'won' || value === 'gave-up';
}

function parseDailyRun(raw: unknown): DailyRunState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<DailyRunState>;
  if (
    typeof candidate.date !== 'string' ||
    typeof candidate.targetId !== 'string' ||
    !Array.isArray(candidate.guesses) ||
    !isValidDailyStatus(candidate.status)
  ) {
    return null;
  }

  const guesses = candidate.guesses.filter(
    (id): id is string => typeof id === 'string' && id.length > 0
  );
  const hintsRaw = candidate.revealedHints as Partial<DailyRevealedHints> | undefined;

  return {
    date: candidate.date,
    targetId: candidate.targetId,
    guesses,
    status: candidate.status,
    revealedHints: {
      silhouette: Boolean(hintsRaw?.silhouette),
      nameClue: Boolean(hintsRaw?.nameClue),
    },
  };
}

export function loadDailyStorage(): DailyStorageV1 {
  try {
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DAILY_STORAGE };
    const parsed = JSON.parse(raw) as Partial<DailyStorageV1>;
    return {
      version: 1,
      currentStreak:
        typeof parsed.currentStreak === 'number' && parsed.currentStreak >= 0
          ? parsed.currentStreak
          : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0
          ? parsed.bestStreak
          : 0,
      gamesPlayed:
        typeof parsed.gamesPlayed === 'number' && parsed.gamesPlayed >= 0
          ? parsed.gamesPlayed
          : 0,
      gamesWon:
        typeof parsed.gamesWon === 'number' && parsed.gamesWon >= 0
          ? parsed.gamesWon
          : 0,
      lastCompletedDate:
        typeof parsed.lastCompletedDate === 'string'
          ? parsed.lastCompletedDate
          : null,
      lastWonDate:
        typeof parsed.lastWonDate === 'string' ? parsed.lastWonDate : null,
      run: parseDailyRun(parsed.run),
    };
  } catch {
    return { ...DEFAULT_DAILY_STORAGE };
  }
}

export function saveDailyStorage(storage: DailyStorageV1): void {
  try {
    window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(storage));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns the live displayed daily streak: 0 if the player missed yesterday and hasn't won today.
 */
export function getEffectiveDailyStreak(
  storage: DailyStorageV1,
  todayStr: string,
  yesterdayStr: string
): number {
  if (
    storage.lastWonDate === todayStr ||
    storage.lastWonDate === yesterdayStr
  ) {
    return storage.currentStreak;
  }
  return 0;
}

export function recordDailyWin(
  storage: DailyStorageV1,
  run: DailyRunState,
  yesterdayStr: string
): DailyStorageV1 {
  const completedRun: DailyRunState = {
    ...run,
    status: 'won',
  };
  if (storage.lastCompletedDate === run.date) {
    return { ...storage, run: completedRun };
  }

  const nextStreak =
    storage.lastWonDate === yesterdayStr ? storage.currentStreak + 1 : 1;

  return {
    ...storage,
    currentStreak: nextStreak,
    bestStreak: Math.max(storage.bestStreak, nextStreak),
    gamesPlayed: storage.gamesPlayed + 1,
    gamesWon: storage.gamesWon + 1,
    lastCompletedDate: run.date,
    lastWonDate: run.date,
    run: completedRun,
  };
}

export function recordDailyGiveUp(
  storage: DailyStorageV1,
  run: DailyRunState
): DailyStorageV1 {
  const completedRun: DailyRunState = {
    ...run,
    status: 'gave-up',
  };
  if (storage.lastCompletedDate === run.date) {
    return { ...storage, run: completedRun };
  }

  return {
    ...storage,
    currentStreak: 0,
    gamesPlayed: storage.gamesPlayed + 1,
    lastCompletedDate: run.date,
    run: completedRun,
  };
}

export function loadLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_KEY);
    return saved === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // Ignore storage errors (e.g., private browsing quota)
  }
}

export function loadColorblindMode(): boolean {
  try {
    return window.localStorage.getItem(COLORBLIND_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveColorblindMode(enabled: boolean): void {
  try {
    window.localStorage.setItem(COLORBLIND_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function loadStreakStats(key: string): StreakStats {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_STREAK_STATS };
    const parsed = JSON.parse(raw) as Partial<StreakStats>;
    return {
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      lastStreak: typeof parsed.lastStreak === 'number' ? parsed.lastStreak : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
    };
  } catch {
    return { ...DEFAULT_STREAK_STATS };
  }
}

function saveStreakStats(key: string, stats: StreakStats): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

export function loadMcStats(): StreakStats {
  return loadStreakStats(MC_STATS_KEY);
}

export function saveMcStats(stats: StreakStats): void {
  saveStreakStats(MC_STATS_KEY, stats);
}

export function loadAcStats(): StreakStats {
  return loadStreakStats(AC_STATS_KEY);
}

export function saveAcStats(stats: StreakStats): void {
  saveStreakStats(AC_STATS_KEY, stats);
}

function getSonataStatsKey(difficulty: SonataDifficulty): string {
  return difficulty === 'easy' ? SONATA_EASY_STATS_KEY : SONATA_HARD_STATS_KEY;
}

export function loadSonataStats(difficulty: SonataDifficulty): SonataStats {
  try {
    const raw = window.localStorage.getItem(getSonataStatsKey(difficulty));
    if (!raw) return { ...DEFAULT_SONATA_STATS };
    const parsed = JSON.parse(raw) as Partial<SonataStats>;
    return {
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      lastStreak: typeof parsed.lastStreak === 'number' ? parsed.lastStreak : 0,
      lastScore: typeof parsed.lastScore === 'number' ? parsed.lastScore : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
    };
  } catch {
    return { ...DEFAULT_SONATA_STATS };
  }
}

export function saveSonataStats(difficulty: SonataDifficulty, stats: SonataStats): void {
  try {
    window.localStorage.setItem(getSonataStatsKey(difficulty), JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}
