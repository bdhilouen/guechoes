import { getLocalizedText } from '../i18n';
import { compareVersions, getEchoAttributes } from './echo-data';
import type { EchoItem, Locale } from '../types/echo';

export const ECHODLE_EPOCH = '2026-04-20';
export const DEFAULT_SHARE_URL = 'https://guechoes.pages.dev';

export const HINT_SILHOUETTE_THRESHOLD = 4;
export const HINT_NAME_CLUE_THRESHOLD = 7;
export const GIVE_UP_THRESHOLD = 5;

export type ExactState = 'correct' | 'wrong';
export type SetState = 'correct' | 'partial' | 'wrong';
export type NumericState = 'correct' | 'higher' | 'lower';
export type VersionState = 'correct' | 'higher' | 'lower' | 'wrong';
export type CellState = 'correct' | 'partial' | 'wrong' | 'higher' | 'lower';

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export interface EchoGuessComparison {
  isCorrect: boolean;
  cost: NumericState;
  class: ExactState;
  attributes: SetState;
  sonataSets: SetState;
  region: ExactState;
  version: VersionState;
}

export interface EchoNameClue {
  initials: string[];
  masked: string;
  wordCount: number;
  isNightmare: boolean;
}

export interface ShareGridOptions {
  dayNumber: number;
  guesses: EchoItem[];
  target: EchoItem;
  status: 'won' | 'gave-up';
  hintsUsed: number;
  locale: Locale;
  url?: string;
}

const MS_PER_DAY = 86_400_000;
const VERSION_PATTERN = /^\d+\.\d+(?:\.\d+)?$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateParts(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Returns local calendar date as YYYY-MM-DD (DST-safe).
 */
export function getLocalDateStr(now: Date = new Date()): string {
  return formatDateParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function parseDateParts(dateStr: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date string: "${dateStr}"`);
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10),
  };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Shifts a YYYY-MM-DD calendar date by `deltaDays` using UTC date math (immune to local DST).
 */
export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatDateParts(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
}

/**
 * Whole calendar days between `startDateStr` and `endDateStr` (DST-safe).
 */
export function diffCalendarDays(startDateStr: string, endDateStr: string): number {
  const start = parseDateParts(startDateStr);
  const end = parseDateParts(endDateStr);
  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

/**
 * 1-based Echodle puzzle number starting at `ECHODLE_EPOCH`.
 */
export function getDayNumber(dateStr: string): number {
  return Math.max(1, diffCalendarDays(ECHODLE_EPOCH, dateStr) + 1);
}

/**
 * Milliseconds remaining until the next local midnight (00:00:00.000).
 */
export function getMsUntilLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

/**
 * Formats milliseconds into `HH:MM:SS` (clamped at `00:00:00`).
 */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

/**
 * 32-bit FNV-1a hash (pure integer math, zero dependencies).
 */
export function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * 32-bit Mulberry32 deterministic PRNG returning values in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canonicalSort(pool: EchoItem[]): EchoItem[] {
  return [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function rawMonthDeck(
  year: number,
  month: number,
  canonical: EchoItem[]
): EchoItem[] {
  const monthKey = `${year}-${pad2(month)}`;
  const rng = mulberry32(fnv1a32(`guechoes:daily:v1:${monthKey}`));
  const deck = [...canonical];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/**
 * Builds the final monthly deck with a non-recursive cross-month cooldown.
 * Swaps only touch indices `0..6` and `31..`, never `21..30`, so `prevMonth`'s
 * final 7 days are identical between raw and final decks (1-step O(N), zero recursion).
 */
export function finalMonthDeck(
  year: number,
  month: number,
  pool: EchoItem[]
): EchoItem[] {
  const canonical = canonicalSort(pool);
  const deck = rawMonthDeck(year, month, canonical);
  const n = deck.length;
  const cooldown = n >= 45 ? 7 : n >= 32 ? 1 : 0;

  if (cooldown > 0) {
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevDays = daysInMonth(prevYear, prevMonth);
    const prevDeck = rawMonthDeck(prevYear, prevMonth, canonical);
    const prevTail = new Set(
      prevDeck.slice(prevDays - cooldown, prevDays).map((e) => e.id)
    );

    let cursor = 31;
    for (let i = 0; i < cooldown; i++) {
      if (prevTail.has(deck[i].id)) {
        while (cursor < n && prevTail.has(deck[cursor].id)) {
          cursor++;
        }
        if (cursor < n) {
          [deck[i], deck[cursor]] = [deck[cursor], deck[i]];
          cursor++;
        }
      }
    }
  }

  return deck;
}

/**
 * Returns the deterministic daily Echo for a given local YYYY-MM-DD date.
 */
export function getDailyEcho(dateStr: string, pool: EchoItem[]): EchoItem {
  if (pool.length === 0) {
    throw new Error('Cannot pick daily Echo from an empty pool');
  }
  const { year, month, day } = parseDateParts(dateStr);
  const deck = finalMonthDeck(year, month, pool);
  return deck[(day - 1) % deck.length];
}

/**
 * Returns yesterday's daily Echo relative to `dateStr` (local YYYY-MM-DD).
 */
export function getYesterdayEcho(dateStr: string, pool: EchoItem[]): EchoItem {
  return getDailyEcho(shiftDateStr(dateStr, -1), pool);
}

function compareUnorderedSets(guessItems: string[], targetItems: string[]): SetState {
  const guessSet = new Set(guessItems);
  const targetSet = new Set(targetItems);

  let overlap = 0;
  for (const item of guessSet) {
    if (targetSet.has(item)) overlap++;
  }

  if (overlap === 0) return 'wrong';
  if (overlap === guessSet.size && overlap === targetSet.size) return 'correct';
  return 'partial';
}

/**
 * Compares a guessed Echo against the target Echo across all 6 Echodle attributes.
 */
export function compareEchoGuess(
  guess: EchoItem,
  target: EchoItem
): EchoGuessComparison {
  const cost: NumericState =
    guess.cost === target.cost
      ? 'correct'
      : guess.cost < target.cost
        ? 'higher'
        : 'lower';

  const echoClass: ExactState =
    guess.class === target.class ? 'correct' : 'wrong';

  const attributes = compareUnorderedSets(
    getEchoAttributes(guess),
    getEchoAttributes(target)
  );

  const sonataSets = compareUnorderedSets(guess.sonataSets, target.sonataSets);

  const region: ExactState =
    guess.region.trim().toLowerCase() === target.region.trim().toLowerCase()
      ? 'correct'
      : 'wrong';

  let version: VersionState = 'wrong';
  if (
    VERSION_PATTERN.test(guess.version.trim()) &&
    VERSION_PATTERN.test(target.version.trim())
  ) {
    const cmp = compareVersions(guess.version, target.version);
    version = cmp === 0 ? 'correct' : cmp < 0 ? 'higher' : 'lower';
  }

  return {
    isCorrect: guess.id === target.id,
    cost,
    class: echoClass,
    attributes,
    sonataSets,
    region,
    version,
  };
}

/**
 * Computes Name Clue hint data (initials per alphanumeric word token, word count, Nightmare flag).
 */
export function buildNameClue(echo: EchoItem, locale: Locale): EchoNameClue {
  const name = getLocalizedText(echo.name, locale).trim();
  const tokens = name.split(/\s+/);
  const initials: string[] = [];
  const maskedTokens: string[] = [];

  for (const token of tokens) {
    let seenFirst = false;
    let masked = '';
    for (const ch of token) {
      if (/[A-Za-z0-9]/.test(ch)) {
        if (!seenFirst) {
          seenFirst = true;
          const upper = ch.toUpperCase();
          initials.push(upper);
          masked += upper;
        } else {
          masked += '_';
        }
      } else {
        masked += ch;
      }
    }
    maskedTokens.push(masked);
  }

  return {
    initials,
    masked: maskedTokens.join(' '),
    wordCount: initials.length,
    isNightmare: Boolean(echo.isNightmare),
  };
}

const SHARE_EMOJI: Record<CellState, string> = {
  correct: '🟩',
  partial: '🟨',
  wrong: '🟥',
  higher: '⬆️',
  lower: '⬇️',
};

/**
 * Builds the spoiler-free chronological share grid (#1 -> #N) in EN or ID.
 */
export function formatShareGrid({
  dayNumber,
  guesses,
  target,
  status,
  hintsUsed,
  locale,
  url = DEFAULT_SHARE_URL,
}: ShareGridOptions): string {
  const count = guesses.length;

  let hintSuffix = '';
  if (hintsUsed > 0) {
    if (locale === 'id') {
      hintSuffix = ` (${hintsUsed} petunjuk)`;
    } else {
      hintSuffix = hintsUsed === 1 ? ' (1 hint)' : ` (${hintsUsed} hints)`;
    }
  }

  let header: string;
  if (locale === 'id') {
    header =
      status === 'won'
        ? `Guechoes Echodle #${dayNumber} — ${count} tebakan${hintSuffix}`
        : `Guechoes Echodle #${dayNumber} — X (${count} tebakan)${hintSuffix}`;
  } else {
    const unit = count === 1 ? 'guess' : 'guesses';
    header =
      status === 'won'
        ? `Guechoes Echodle #${dayNumber} — ${count} ${unit}${hintSuffix}`
        : `Guechoes Echodle #${dayNumber} — X (${count} ${unit})${hintSuffix}`;
  }

  const rows = guesses.map((guess) => {
    const cmp = compareEchoGuess(guess, target);
    return [
      SHARE_EMOJI[cmp.cost],
      SHARE_EMOJI[cmp.class],
      SHARE_EMOJI[cmp.attributes],
      SHARE_EMOJI[cmp.sonataSets],
      SHARE_EMOJI[cmp.region],
      SHARE_EMOJI[cmp.version],
    ].join('');
  });

  return [header, ...rows, url].join('\n');
}
