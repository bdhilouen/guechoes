import echoesRaw from '../data/echoes.json';
import sonataSetsRaw from '../data/sonata-sets.json';
import type { EchoItem, SonataSet } from '../types/echo';

export const echoes = echoesRaw as EchoItem[];
export const sonataSets = sonataSetsRaw as SonataSet[];

export const echoById = new Map<string, EchoItem>(echoes.map((e) => [e.id, e]));
export const sonataById = new Map<string, SonataSet>(sonataSets.map((s) => [s.id, s]));

export const regularEchoes = echoes.filter((e) => !e.isNightmare);
export const regularBossEchoes = regularEchoes.filter((e) => e.cost === 4);
export const bossEchoes = echoes.filter((e) => e.cost === 4);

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
