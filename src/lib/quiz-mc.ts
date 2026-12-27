import type { EchoItem } from '../types/echo';

export function getVariantFamily(echo: EchoItem): string {
  return echo.variantOf ?? echo.id;
}

export function distractorScore(candidate: EchoItem, target: EchoItem): number {
  let score = 0;
  if (candidate.class === target.class) score += 4;
  if (candidate.cost === target.cost) score += 3;
  if (candidate.element === target.element) score += 2;
  if (candidate.region && candidate.region === target.region) score += 1;
  if (candidate.sonataSets.some((s) => target.sonataSets.includes(s))) score += 2;
  return score;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Selects 3 plausible distractors scaled to the player's current streak:
 * - Streak 0–4: moderate similarity, never sibling Nightmare/base variants.
 * - Streak 5–14: high similarity (same class/cost prioritized), still avoids sibling variants.
 * - Streak 15+: tightest similarity (may include Nightmare/base siblings).
 */
export function pickDistractors(
  target: EchoItem,
  pool: EchoItem[],
  streak: number,
  count = 3
): EchoItem[] {
  const targetFamily = getVariantFamily(target);
  const allowSibling = streak >= 15;

  const eligible = pool.filter((candidate) => {
    if (candidate.id === target.id) return false;
    if (!allowSibling && getVariantFamily(candidate) === targetFamily) return false;
    return true;
  });

  const scored = eligible.map((echo) => ({
    echo,
    score: distractorScore(echo, target),
  }));

  let primaryBand: EchoItem[];
  let fallbackBand: EchoItem[];

  if (streak < 5) {
    primaryBand = scored.filter((s) => s.score >= 3 && s.score <= 7).map((s) => s.echo);
    fallbackBand = scored.filter((s) => s.score < 3 || s.score > 7).map((s) => s.echo);
  } else if (streak < 15) {
    primaryBand = scored.filter((s) => s.score >= 7).map((s) => s.echo);
    fallbackBand = scored
      .filter((s) => s.score < 7)
      .sort((a, b) => b.score - a.score)
      .map((s) => s.echo);
  } else {
    const sorted = [...scored].sort((a, b) => b.score - a.score);
    // Take top tier of closest lookalikes so high streaks stay tense
    primaryBand = sorted.slice(0, Math.max(count * 3, 9)).map((s) => s.echo);
    fallbackBand = sorted.slice(primaryBand.length).map((s) => s.echo);
  }

  const picked: EchoItem[] = [];
  for (const candidate of shuffleArray(primaryBand)) {
    if (picked.length >= count) break;
    picked.push(candidate);
  }
  if (picked.length < count) {
    for (const candidate of shuffleArray(fallbackBand)) {
      if (picked.length >= count) break;
      picked.push(candidate);
    }
  }
  return picked;
}

export function buildMcRound(target: EchoItem, pool: EchoItem[], streak: number): EchoItem[] {
  const distractors = pickDistractors(target, pool, streak, 3);
  return shuffleArray([target, ...distractors]);
}
