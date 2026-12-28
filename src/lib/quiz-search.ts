import Fuse, { type IFuseOptions } from 'fuse.js';
import type { EchoItem, Locale } from '../types/echo';

export interface SearchableEcho {
  id: string;
  echo: EchoItem;
  nameEn: string;
  nameId: string;
  normalizedEn: string;
  normalizedId: string;
  aliases: string[];
}

export interface EchoSearchIndex {
  search: (query: string, limit?: number) => EchoItem[];
  findExact: (query: string) => EchoItem | null;
}

const CURATED_ALIASES: Record<string, string[]> = {
  jue: ['jue'],
  'bell-borne-geochelone': ['turtle', 'bell borne', 'bellborne', 'geochelone'],
};

/**
 * Normalizes Echo names and player queries:
 * strips diacritics ("Jué" -> "jue"), lowercases, removes apostrophes,
 * turns punctuation separators into spaces, and collapses whitespace.
 */
export function normalizeQuery(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[:\-_/]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildAliases(echo: EchoItem): string[] {
  const aliases = new Set<string>(CURATED_ALIASES[echo.id] ?? []);

  const normEn = normalizeQuery(echo.name.en);
  if (normEn) aliases.add(normEn);

  // Hyphen-collapsed alias (e.g., "Bell-Borne Geochelone" -> "bellborne geochelone")
  if (echo.name.en.includes('-')) {
    const collapsed = echo.name.en
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/-/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (collapsed && collapsed !== normEn) {
      aliases.add(collapsed);
    }
  }

  // Nightmare shorthand (e.g., "Nightmare: Crownless" -> "nm crownless")
  if (echo.isNightmare) {
    const withoutPrefix = normEn
      .replace(/^reminiscence\s+/, '')
      .replace(/^nightmare\s+/, '')
      .trim();
    if (withoutPrefix) {
      aliases.add(`nm ${withoutPrefix}`);
    }
  }

  return Array.from(aliases);
}

export function createEchoFuseOptions(locale: Locale): IFuseOptions<SearchableEcho> {
  return {
    isCaseSensitive: false,
    ignoreDiacritics: true,
    ignoreLocation: true,
    threshold: 0.35,
    minMatchCharLength: 2,
    includeScore: true,
    shouldSort: true,
    keys: [
      { name: locale === 'id' ? 'nameId' : 'nameEn', weight: 1.0 },
      { name: locale === 'id' ? 'nameEn' : 'nameId', weight: 0.8 },
      { name: locale === 'id' ? 'normalizedId' : 'normalizedEn', weight: 0.9 },
      { name: 'aliases', weight: 0.6 },
    ],
  };
}

export function createEchoSearchIndex(
  pool: EchoItem[],
  locale: Locale
): EchoSearchIndex {
  const items: SearchableEcho[] = pool.map((echo) => ({
    id: echo.id,
    echo,
    nameEn: echo.name.en,
    nameId: echo.name.id || echo.name.en,
    normalizedEn: normalizeQuery(echo.name.en),
    normalizedId: normalizeQuery(echo.name.id || echo.name.en),
    aliases: buildAliases(echo),
  }));

  const exactMap = new Map<string, EchoItem>();
  for (const item of items) {
    if (item.normalizedEn && !exactMap.has(item.normalizedEn)) {
      exactMap.set(item.normalizedEn, item.echo);
    }
    if (item.normalizedId && !exactMap.has(item.normalizedId)) {
      exactMap.set(item.normalizedId, item.echo);
    }
  }

  const fuse = new Fuse(items, createEchoFuseOptions(locale));

  const findExact = (query: string): EchoItem | null => {
    const norm = normalizeQuery(query);
    if (!norm) return null;
    return exactMap.get(norm) ?? null;
  };

  const search = (query: string, limit = 6): EchoItem[] => {
    const trimmed = query.trim();
    const norm = normalizeQuery(trimmed);
    if (!norm) return [];

    // For a single character, use prefix matching so the dropdown responds immediately without fuzzy noise
    if (norm.length === 1) {
      const prefixHits: EchoItem[] = [];
      for (const item of items) {
        const primary = locale === 'id' ? item.normalizedId : item.normalizedEn;
        const secondary = locale === 'id' ? item.normalizedEn : item.normalizedId;
        if (primary.startsWith(norm) || secondary.startsWith(norm)) {
          prefixHits.push(item.echo);
          if (prefixHits.length >= limit) break;
        }
      }
      return prefixHits;
    }

    const rawResults = fuse.search(trimmed, { limit: limit + 2 });
    const seen = new Set<string>();
    const results: EchoItem[] = [];

    // Always place an exact normalized match first
    const exact = exactMap.get(norm);
    if (exact) {
      seen.add(exact.id);
      results.push(exact);
    }

    for (const hit of rawResults) {
      if (results.length >= limit) break;
      if (seen.has(hit.item.id)) continue;
      seen.add(hit.item.id);
      results.push(hit.item.echo);
    }

    return results;
  };

  return { search, findExact };
}
