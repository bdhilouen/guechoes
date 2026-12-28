import type { EchoItem } from '../types/echo';

export interface SonataEvalResult {
  hits: number;
  wrong: number;
  missed: number;
  isPerfect: boolean;
  roundScore: number;
  continues: boolean;
}

/**
 * Selection cap: 4 by default (since Echoes like Flora Drone, Mining Drone,
 * and Zip Zap belong to 4 Sonata sets), expanding automatically if an Echo
 * ever belongs to 5+ sets.
 */
export function getMaxSonataSelection(echo: EchoItem): number {
  return Math.max(4, echo.sonataSets.length);
}

/**
 * Evaluates a player's Sonata selection against the target Echo's Sonata sets.
 * Balanced rule:
 * - +1 per correctly matched Sonata set
 * - Perfect bonus: +1 for single-set Echoes, +2 for multi-set Echoes
 * - Streak continues when at least 1 set is correct and 0 wrong sets are picked
 */
export function evaluateSonataGuess(
  targetSets: string[],
  selectedIds: string[],
  mode: 'balanced' | 'strict' = 'balanced'
): SonataEvalResult {
  const target = new Set(targetSets);
  const selected = new Set(selectedIds);

  let hits = 0;
  let wrong = 0;
  for (const id of selected) {
    if (target.has(id)) hits++;
    else wrong++;
  }

  const missed = target.size - hits;
  const isPerfect = wrong === 0 && missed === 0;
  const perfectBonus = isPerfect ? (target.size > 1 ? 2 : 1) : 0;
  const roundScore = hits + perfectBonus;

  const continues =
    mode === 'strict' ? isPerfect : hits >= 1 && wrong === 0;

  return { hits, wrong, missed, isPerfect, roundScore, continues };
}
