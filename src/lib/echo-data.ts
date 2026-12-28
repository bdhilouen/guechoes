import echoesRaw from '../data/echoes.json';
import sonataSetsRaw from '../data/sonata-sets.json';
import type { EchoAttribute, EchoClass, EchoItem, SonataSet } from '../types/echo';

export const echoes = echoesRaw as EchoItem[];
export const sonataSets = sonataSetsRaw as SonataSet[];

export const echoById = new Map<string, EchoItem>(echoes.map((e) => [e.id, e]));
export const sonataById = new Map<string, SonataSet>(sonataSets.map((s) => [s.id, s]));

export const regularEchoes = echoes.filter((e) => !e.isNightmare);
export const regularBossEchoes = regularEchoes.filter((e) => e.cost === 4);
export const bossEchoes = echoes.filter((e) => e.cost === 4);

export const ECHO_CLASSES: EchoClass[] = ['Common', 'Elite', 'Overlord', 'Calamity'];
export const ECHO_ATTRIBUTES: EchoAttribute[] = [
  'Glacio',
  'Fusion',
  'Electro',
  'Aero',
  'Spectro',
  'Havoc',
  'Physical',
];

export const echoesBySonata = new Map<string, EchoItem[]>();
for (const s of sonataSets) {
  echoesBySonata.set(s.id, []);
}
for (const echo of echoes) {
  for (const sonataId of echo.sonataSets) {
    const list = echoesBySonata.get(sonataId);
    if (list) list.push(echo);
  }
}

export const nightmareVariantsByBaseId = new Map<string, EchoItem[]>();
for (const echo of echoes) {
  if (!echo.variantOf) continue;
  const list = nightmareVariantsByBaseId.get(echo.variantOf);
  if (list) {
    list.push(echo);
  } else {
    nightmareVariantsByBaseId.set(echo.variantOf, [echo]);
  }
}

export const echoRegions = Array.from(new Set(echoes.map((e) => e.region).filter(Boolean))).sort(
  (a, b) => a.localeCompare(b)
);

/**
 * Returns all damage attributes dealt by an Echo (supports dual-attribute Echoes
 * such as Nightmare: Kelpie `['Glacio', 'Aero']` while falling back to `[echo.attribute]`).
 */
export function getEchoAttributes(
  echo: Pick<EchoItem, 'attribute' | 'attributes'>
): EchoAttribute[] {
  return Array.isArray(echo.attributes) && echo.attributes.length > 0
    ? echo.attributes
    : [echo.attribute];
}

/**
 * Formats an Echo's attribute(s) for display (e.g. `"Glacio / Aero"` or `"Fusion"`).
 */
export function formatEchoAttributes(
  echo: Pick<EchoItem, 'attribute' | 'attributes'>,
  separator = ' / '
): string {
  return getEchoAttributes(echo).join(separator);
}

function parseVersionParts(version: string): number[] {
  if (!version) return [];
  return version
    .trim()
    .split('.')
    .map((part) => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
}

/**
 * Compares two Wuthering Waves patch version strings numerically (e.g. `"1.1"`, `"2.0"`, `"2.10"`).
 * Returns `-1` if `a < b`, `0` if `a === b`, or `1` if `a > b`.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const partsA = parseVersionParts(a);
  const partsB = parseVersionParts(b);
  const maxLen = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < maxLen; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA < numB) return -1;
    if (numA > numB) return 1;
  }
  return 0;
}

export const echoVersions = Array.from(new Set(echoes.map((e) => e.version).filter(Boolean))).sort(
  (a, b) => compareVersions(a, b)
);

/**
 * Returns a new Fisher-Yates shuffled copy of the given array.
 * If `avoidFirstId` is provided and the array has >1 item, swaps position 0
 * so consecutive shuffle bags never repeat the same Echo back-to-back.
 */
export function createShuffleBag(pool: EchoItem[], avoidFirstId?: string): EchoItem[] {
  const bag = [...pool];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (avoidFirstId && bag.length > 1 && bag[0].id === avoidFirstId) {
    const swapIdx = 1 + Math.floor(Math.random() * (bag.length - 1));
    [bag[0], bag[swapIdx]] = [bag[swapIdx], bag[0]];
  }
  return bag;
}
