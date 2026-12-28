import type { Locale } from '../types/echo';

const LOCALE_KEY = 'guechoes:locale';
const MC_STATS_KEY = 'guechoes:stats:mc:v1';
const AC_STATS_KEY = 'guechoes:stats:ac:v1';
const SONATA_EASY_STATS_KEY = 'guechoes:stats:sonata:easy:v1';
const SONATA_HARD_STATS_KEY = 'guechoes:stats:sonata:hard:v1';

export type SonataDifficulty = 'easy' | 'hard';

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
