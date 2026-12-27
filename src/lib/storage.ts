import type { Locale } from '../types/echo';

const LOCALE_KEY = 'guechoes:locale';
const MC_STATS_KEY = 'guechoes:stats:mc:v1';

export interface StreakStats {
  bestStreak: number;
  lastStreak: number;
  gamesPlayed: number;
}

const DEFAULT_STREAK_STATS: StreakStats = {
  bestStreak: 0,
  lastStreak: 0,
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

export function loadMcStats(): StreakStats {
  try {
    const raw = window.localStorage.getItem(MC_STATS_KEY);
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

export function saveMcStats(stats: StreakStats): void {
  try {
    window.localStorage.setItem(MC_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}
