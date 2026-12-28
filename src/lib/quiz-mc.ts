import type { EchoItem } from '../types/echo';

const STOP_WORDS = new Set(['of', 'the', 'and', 'to', 'in', 'a', 'an', 'for']);

export function getVariantFamily(echo: EchoItem): string {
  return echo.variantOf ?? echo.id;
}

function tokenizeName(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function normalizeCompact(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function bigramDice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    counts.set(bg, (counts.get(bg) ?? 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const c = counts.get(bg) ?? 0;
    if (c > 0) {
      overlap++;
      counts.set(bg, c - 1);
    }
  }
  return (2 * overlap) / (a.length + b.length - 2);
}

function sharedPrefixLen(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[i] === b[i]) i++;
  return i;
}

/**
 * Returns a name-similarity breakdown between two Echo names.
 * `strongFamily` is true when they share a distinctive Echo word/root (e.g.
 * "Chop Chop" / "Chop Chop: Leftless", "Violet-Feathered Heron" / "Cyan-Feathered Heron",
 * "Aero Drake" / "Glacio Drake", "Kronablight" / "Kronaclaw").
 */
export function computeNameSimilarity(
  aName: string,
  bName: string
): { score: number; strongFamily: boolean } {
  const tokensA = tokenizeName(aName);
  const tokensB = tokenizeName(bName);
  const setB = new Set(tokensB);

  let sharedDistinctive = 0;
  let sharedWeak = 0;
  for (const tok of new Set(tokensA)) {
    if (!setB.has(tok)) continue;
    // "reminiscence" and "nightmare" group too many unrelated bosses, so give them lower weight
    if (tok === 'reminiscence' || tok === 'nightmare') {
      sharedWeak++;
    } else {
      sharedDistinctive++;
    }
  }

  const compactA = normalizeCompact(aName);
  const compactB = normalizeCompact(bName);
  const prefix = sharedPrefixLen(compactA, compactB);
  const dice = bigramDice(compactA, compactB);

  let score = sharedDistinctive * 10 + sharedWeak * 3;
  if (prefix >= 5) score += 6;
  else if (prefix >= 4) score += 3;
  score += dice * 4;

  const strongFamily = sharedDistinctive >= 1 || prefix >= 5;
  return { score, strongFamily };
}

export function traitScore(candidate: EchoItem, target: EchoItem): number {
  let score = 0;
  if (candidate.class === target.class) score += 4;
  if (candidate.cost === target.cost) score += 3;
  if (candidate.attribute === target.attribute) score += 2;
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

export type DifficultyTier = 'warmup' | 'standard' | 'master';

export function getDifficultyTier(streak: number): DifficultyTier {
  if (streak < 5) return 'warmup';
  if (streak < 15) return 'standard';
  return 'master';
}

/**
 * Selects 3 plausible distractors with balanced name-similarity + Echo traits:
 * - Guarantees at least 1 name-similar distractor (so 2+ choices share a name/root
 *   when siblings exist, e.g. Chop Chop + Chop Chop: Leftless or Heron + Heron).
 * - Caps same-family distractors at MAX 2 (target + 1 or 2 similar, never 4/4 identical names).
 * - Fills the remaining 1–2 slots with trait-matched Echoes from DIFFERENT name families
 *   (same class/cost/attribute/sonata), keeping choices cohesive rather than random.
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

  const analyzed = eligible.map((echo) => {
    const nameSim = computeNameSimilarity(target.name.en, echo.name.en);
    const tScore = traitScore(echo, target);
    return {
      echo,
      nameScore: nameSim.score,
      strongFamily: nameSim.strongFamily,
      traitScore: tScore,
      combined: nameSim.score + tScore * 0.9,
    };
  });

  const picked: EchoItem[] = [];
  const pickedIds = new Set<string>();
  const addPick = (item: EchoItem) => {
    if (picked.length >= count || pickedIds.has(item.id)) return;
    pickedIds.add(item.id);
    picked.push(item);
  };

  // 1) Pick 1–2 name-similar distractors (prefer true shared-word families like Chop Chop / Heron / Drake)
  const strongMatches = analyzed
    .filter((a) => a.strongFamily)
    .sort((a, b) => b.nameScore - a.nameScore || b.traitScore - a.traitScore);

  const desiredFamilyCount =
    strongMatches.length >= 2 && (streak >= 10 || Math.random() < 0.35) ? 2 : 1;

  if (strongMatches.length > 0) {
    // Shuffle among top strong matches so repeated plays still feel fresh
    const topPool = strongMatches.slice(0, Math.max(desiredFamilyCount * 2, 5));
    for (const m of shuffleArray(topPool)) {
      if (picked.length >= desiredFamilyCount) break;
      addPick(m.echo);
    }
  } else {
    // Fallback when target has a unique name (no shared word): pick the closest lexical match
    const lexSorted = [...analyzed].sort(
      (a, b) => b.nameScore + b.traitScore * 0.5 - (a.nameScore + a.traitScore * 0.5)
    );
    const topLex = lexSorted.slice(0, 4);
    if (topLex.length > 0) {
      addPick(shuffleArray(topLex)[0].echo);
    }
  }

  // 2) Fill remaining slots strictly from OTHER name families when possible (prevents 4x Chop Chop!)
  //    Prefer same Class / Cost / Attribute / Sonata so they still feel intentionally matched.
  const remainingOtherFamily = analyzed
    .filter((a) => !pickedIds.has(a.echo.id) && !a.strongFamily)
    .sort((a, b) => b.traitScore - a.traitScore || b.nameScore - a.nameScore);

  const tierBand =
    streak < 5
      ? remainingOtherFamily.slice(0, 28)
      : streak < 15
        ? remainingOtherFamily.slice(0, 18)
        : remainingOtherFamily.slice(0, 12);

  for (const item of shuffleArray(tierBand)) {
    if (picked.length >= count) break;
    addPick(item.echo);
  }

  // 3) Final safety fallback (only if pool is unusually tiny)
  if (picked.length < count) {
    for (const item of shuffleArray(analyzed)) {
      if (picked.length >= count) break;
      addPick(item.echo);
    }
  }

  return picked;
}

export function buildMcRound(target: EchoItem, pool: EchoItem[], streak: number): EchoItem[] {
  const distractors = pickDistractors(target, pool, streak, 3);
  return shuffleArray([target, ...distractors]);
}
