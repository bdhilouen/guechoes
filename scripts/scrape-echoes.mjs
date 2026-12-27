/**
 * Guechoes data scraping pipeline
 *
 * Primary source: https://api-v2.encore.moe/api/en/echo (single JSON GET)
 * Cross-check:    https://wuthering.gg/echos (single HTML GET, 187 playable Echoes as of 2026-12-12)
 *
 * Notes:
 * - Neither encore.moe (/api/id/echo returns raw MonsterInfo_* keys) nor wuthering.gg (/id/echos
 *   keeps EN Echo/Sonata names) currently exposes usable Indonesian Echo/Sonata names.
 *   We therefore set `name.id` to the English name as fallback.
 * - `region` and `version` are not exposed by either list endpoint, so they are intentionally
 *   left as empty strings `""` rather than fabricating unverified patch/region metadata.
 * - Cosmetic Phantom skins (`Type === "Phantom Appearance"` or `"Phantom: "` prefix), raw
 *   placeholder keys (`MonsterInfo_*`), and event/Resonator duplicate entries (`6020xxx`–`6030xxx`
 *   or non-playable `PhantomType === 2` rows) are excluded.
 *   Playable Echoes with `PhantomType === 2` in encore.moe (e.g. Lottie Lost, Cuddle Wuddle) are
 *   preserved via the wuthering.gg cross-check.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ENCORE_ECHO_URL = 'https://api-v2.encore.moe/api/en/echo';
const WUTHERING_ECHO_URL = 'https://wuthering.gg/echos';

const ECHOES_JSON_PATH = path.join(ROOT, 'src', 'data', 'echoes.json');
const SONATA_JSON_PATH = path.join(ROOT, 'src', 'data', 'sonata-sets.json');
const ECHOES_IMG_DIR = path.join(ROOT, 'public', 'images', 'echoes');
const SONATA_IMG_DIR = path.join(ROOT, 'public', 'images', 'sonata');

const CONCURRENCY = 6;
const RETRY_LIMIT = 3;
const RETRY_BASE_MS = 400;

const VALID_ELEMENTS = new Set([
  'Glacio',
  'Fusion',
  'Electro',
  'Aero',
  'Spectro',
  'Havoc',
  'Physical',
]);

const RARITY_MAP = {
  0: { cost: 1, class: 'Common' },
  1: { cost: 3, class: 'Elite' },
  2: { cost: 4, class: 'Overlord' },
  3: { cost: 4, class: 'Calamity' },
};

const SONATA_COLOR_RULES = [
  { pattern: /Ice/i, color: '#60a5fa' }, // Glacio
  { pattern: /Fire/i, color: '#f97316' }, // Fusion
  { pattern: /Thunder/i, color: '#a855f7' }, // Electro
  { pattern: /Wind/i, color: '#2dd4bf' }, // Aero
  { pattern: /Light/i, color: '#eab308' }, // Spectro
  { pattern: /Dark/i, color: '#ec4899' }, // Havoc
  { pattern: /Cure/i, color: '#4ade80' }, // Healing / Rejuvenating
  { pattern: /Cloud/i, color: '#94a3b8' }, // Moonlit / Support
  { pattern: /Attack/i, color: '#cbd5e1' }, // ATK / Lingering
  { pattern: /Energy/i, color: '#38bdf8' }, // ER / Tidebreaking
  { pattern: /Cooperate/i, color: '#818cf8' }, // Coordinated / Empyrean
  { pattern: /Shield/i, color: '#fbbf24' }, // Shield / Crown of Valor
  { pattern: /Support/i, color: '#a3e635' }, // Support / Law of Harmony
  { pattern: /Adam/i, color: '#ef4444' }, // Collab / Physical accent
  { pattern: /Yangyang/i, color: '#34d399' }, // Feather / Aero-like
  { pattern: /Qingxiao/i, color: '#f43f5e' }, // Crimson accent
  { pattern: /Jingran/i, color: '#fb923c' }, // Lantern / Warm amber
  { pattern: /Xin/i, color: '#c084fc' }, // Vigil / Violet
];

function deriveAccentColor(fetterGroup) {
  const iconFile = fetterGroup.Icon ? path.basename(fetterGroup.Icon) : '';
  for (const rule of SONATA_COLOR_RULES) {
    if (rule.pattern.test(iconFile)) {
      return rule.color;
    }
  }
  const name = fetterGroup.Name || '';
  if (/frost|snow|ice|glacio/i.test(name)) return '#60a5fa';
  if (/flame|molten|fire|star|amber|blaze/i.test(name)) return '#f97316';
  if (/thunder|electric|volt|neon/i.test(name)) return '#a855f7';
  if (/gale|wind|welkin|aero|feathered/i.test(name)) return '#2dd4bf';
  if (/light|radiance|celestial|dawn|gilded/i.test(name)) return '#eab308';
  if (/havoc|eclipse|midnight|shadow|void|dream/i.test(name)) return '#ec4899';
  if (/glow|cure|harmony|vigil|vow/i.test(name)) return '#4ade80';
  return '#94a3b8';
}

function slugify(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function normalizeElement(rawElement) {
  const name = rawElement?.Name?.trim();
  if (!name || /non-?elemental|kinetic/i.test(name)) {
    return { element: 'Physical', fellBack: true };
  }
  if (VALID_ELEMENTS.has(name)) {
    return { element: name, fellBack: false };
  }
  return { element: 'Physical', fellBack: true };
}

function inferPieceBonus(fetterGroup) {
  const keys = (fetterGroup.Fetters || [])
    .map((f) => Number(f.Key))
    .filter((k) => Number.isFinite(k) && k > 0);
  if (keys.includes(5)) return 5;
  if (keys.includes(3)) return 3;
  if (keys.includes(1)) return 1;
  return undefined;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, label) {
  let lastErr;
  for (let attempt = 1; attempt <= RETRY_LIMIT; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'guechoes-data-scraper/1.0',
          Accept: '*/*',
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_LIMIT) {
        await sleep(RETRY_BASE_MS * attempt);
      }
    }
  }
  throw new Error(`Failed to fetch ${label} (${url}): ${lastErr?.message || lastErr}`);
}

async function fetchWutheringNames() {
  try {
    const res = await fetchWithRetry(WUTHERING_ECHO_URL, 'wuthering.gg/echos');
    const html = await res.text();
    const matches = [
      ...html.matchAll(/href="\/echos\/([^"]+)"[\s\S]*?<div class="name"[^>]*>([\s\S]*?)<\/div>/g),
    ];
    const entries = matches.map((m) => ({
      slug: m[1].trim(),
      name: decodeHtml(m[2]),
    }));
    return {
      ok: true,
      entries,
      nameSet: new Set(entries.map((e) => e.name.toLowerCase())),
    };
  } catch (err) {
    console.warn(`[warn] Could not fetch wuthering.gg cross-check: ${err.message}`);
    return { ok: false, entries: [], nameSet: new Set() };
  }
}

async function downloadImageWithFallback(urls, destPath, force = false) {
  if (!force) {
    try {
      const stat = await fs.stat(destPath);
      if (stat.size > 0) {
        return { status: 'skipped', bytes: stat.size, url: null };
      }
    } catch {
      // File doesn't exist yet; proceed to download
    }
  }
  const candidates = urls.filter(Boolean);
  let lastErr;
  for (let i = 0; i < candidates.length; i++) {
    const url = candidates[i];
    try {
      const res = await fetchWithRetry(url, path.basename(destPath));
      const arrayBuffer = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length === 0) {
        throw new Error(`Downloaded empty file for ${path.basename(destPath)}`);
      }
      await fs.writeFile(destPath, buffer);
      return { status: i === 0 ? 'downloaded' : 'fallback', bytes: buffer.length, url };
    } catch (err) {
      lastErr = err;
    }
  }
  return { status: 'missing', bytes: 0, error: lastErr?.message || 'All candidate URLs failed' };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function next() {
    while (nextIndex < items.length) {
      const i = nextIndex++;
      results[i] = await worker(items[i], i);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

function selectPlayableEchoes(rawEchoes, wutheringNameSet) {
  const stats = {
    rawTotal: rawEchoes.length,
    excludedPhantomTypeOrName: 0,
    excludedRawPlaceholder: 0,
    excludedEventOrResonatorRange: 0,
    excludedNonPlayablePhantomType2: 0,
    restoredFromWuthering: [],
    deduplicatedCount: 0,
  };

  const candidates = [];

  for (const item of rawEchoes) {
    const name = String(item.Name || '').trim();
    const id = Number(item.Id);

    if (!name || /^MonsterInfo_/i.test(name)) {
      stats.excludedRawPlaceholder++;
      continue;
    }

    if (item.Type === 'Phantom Appearance' || /^Phantom:/i.test(name)) {
      stats.excludedPhantomTypeOrName++;
      continue;
    }

    // Event/boss-rush duplicates (6020xxx) and Resonator entries (6030xxx)
    if (id >= 6020000 && id < 6040000) {
      stats.excludedEventOrResonatorRange++;
      continue;
    }

    const inWuthering = wutheringNameSet.has(name.toLowerCase());
    if (item.PhantomType === 1) {
      candidates.push(item);
    } else if (inWuthering) {
      candidates.push(item);
      stats.restoredFromWuthering.push({ id, name, phantomType: item.PhantomType });
    } else {
      stats.excludedNonPlayablePhantomType2++;
    }
  }

  // Deduplicate by lowercase name, preferring PhantomType === 1, more FetterGroups, and base 6000xxx/lower ID
  const byName = new Map();
  for (const item of candidates) {
    const key = String(item.Name).trim().toLowerCase();
    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, item);
      continue;
    }
    stats.deduplicatedCount++;

    const score = (e) => {
      let s = 0;
      if (e.PhantomType === 1) s += 1000;
      const eid = Number(e.Id);
      if (eid >= 6000000 && eid < 6010000) s += 100;
      s += (e.FetterGroups || []).length * 10;
      s += (e.ItemIds || []).length;
      return s;
    };

    if (score(item) > score(existing)) {
      byName.set(key, item);
    }
  }

  return { echoes: [...byName.values()], stats };
}

async function main() {
  const forceImages = process.argv.includes('--force-images');

  console.log('[scrape] Fetching encore.moe echo API and wuthering.gg/echos...');
  const [encoreRes, wuthering] = await Promise.all([
    fetchWithRetry(ENCORE_ECHO_URL, 'api-v2.encore.moe/api/en/echo'),
    fetchWutheringNames(),
  ]);

  const encoreJson = await encoreRes.json();
  const rawEchoes = Array.isArray(encoreJson?.Echo) ? encoreJson.Echo : [];
  if (rawEchoes.length === 0) {
    throw new Error('encore.moe response did not contain a non-empty Echo array.');
  }

  const { echoes: keptRaw, stats } = selectPlayableEchoes(rawEchoes, wuthering.nameSet);

  // Build unique Sonata sets strictly from kept Echoes
  const sonataById = new Map();
  const fgIdToSlug = new Map();

  for (const item of keptRaw) {
    for (const fg of item.FetterGroups || []) {
      const slug = slugify(fg.Name);
      if (!slug) continue;
      fgIdToSlug.set(fg.Id, slug);
      if (!sonataById.has(slug)) {
        const pieceBonus = inferPieceBonus(fg);
        const setObj = {
          id: slug,
          name: {
            en: String(fg.Name).trim(),
            id: String(fg.Name).trim(), // EN fallback (no ID translations on encore.moe or wuthering.gg)
          },
          icon: `/images/sonata/${slug}.webp`,
          accentColor: deriveAccentColor(fg),
          version: '',
          ...(pieceBonus ? { pieceBonus } : {}),
        };
        sonataById.set(slug, { data: setObj, sourceIcon: fg.Icon, sourceId: fg.Id });
      }
    }
  }

  // Sort sonata sets deterministically by encore.moe FetterGroup Id ascending
  const sonataRecords = [...sonataById.values()].sort((a, b) => a.sourceId - b.sourceId);
  const sonataSets = sonataRecords.map((r) => r.data);

  // Build echo slug lookup for Nightmare variantOf linking
  const allSlugs = new Set(keptRaw.map((e) => slugify(e.Name)));

  let elementFallbackCount = 0;
  const echoesRecords = keptRaw.map((item) => {
    const nameEn = String(item.Name).trim();
    const id = slugify(nameEn);
    const rarityInfo = RARITY_MAP[item.Rarity];
    if (!rarityInfo) {
      throw new Error(`Unknown Rarity=${item.Rarity} for Echo "${nameEn}" (Id=${item.Id})`);
    }

    const { element, fellBack } = normalizeElement(item.Element);
    if (fellBack) elementFallbackCount++;

    const sonataSetIds = [
      ...new Set(
        (item.FetterGroups || [])
          .map((fg) => fgIdToSlug.get(fg.Id))
          .filter(Boolean)
      ),
    ];

    const isNightmare = /^Nightmare:/i.test(nameEn);
    let variantOf;
    if (isNightmare) {
      const baseSlug = slugify(nameEn.replace(/^Nightmare:\s*/i, ''));
      if (allSlugs.has(baseSlug)) {
        variantOf = baseSlug;
      }
    }

    const echoObj = {
      id,
      name: {
        en: nameEn,
        id: nameEn, // EN fallback (no ID translations on encore.moe or wuthering.gg)
      },
      cost: rarityInfo.cost,
      class: rarityInfo.class,
      element,
      sonataSets: sonataSetIds,
      region: '',
      version: '',
      image: `/images/echoes/${id}.webp`,
      ...(isNightmare ? { isNightmare: true } : {}),
      ...(variantOf ? { variantOf } : {}),
    };

    return {
      data: echoObj,
      sourceIcons: [item.Icon, item.IconMiddle, item.IconSmall].filter(Boolean),
      sourceId: item.Id,
    };
  });

  // Sort echoes deterministically by cost ascending, then name ascending
  echoesRecords.sort((a, b) => {
    if (a.data.cost !== b.data.cost) return a.data.cost - b.data.cost;
    return a.data.name.en.localeCompare(b.data.name.en);
  });
  const echoes = echoesRecords.map((r) => r.data);

  // Verify unique IDs
  const seenEchoIds = new Set();
  for (const e of echoes) {
    if (seenEchoIds.has(e.id)) throw new Error(`Duplicate echo slug detected: ${e.id}`);
    seenEchoIds.add(e.id);
  }

  // Ensure output directories exist
  await Promise.all([
    fs.mkdir(path.dirname(ECHOES_JSON_PATH), { recursive: true }),
    fs.mkdir(ECHOES_IMG_DIR, { recursive: true }),
    fs.mkdir(SONATA_IMG_DIR, { recursive: true }),
  ]);

  // Download Echo icons first so unreleased entries whose icons 404 on CDN are excluded cleanly
  console.log(`[scrape] Downloading ${echoesRecords.length} Echo icons (concurrency ${CONCURRENCY})...`);
  const echoDlResults = await runPool(echoesRecords, CONCURRENCY, async (rec) => {
    const dest = path.join(ECHOES_IMG_DIR, `${rec.data.id}.webp`);
    const res = await downloadImageWithFallback(rec.sourceIcons, dest, forceImages);
    return { id: rec.data.id, ...res };
  });

  const missingEchoIdSet = new Set(
    echoDlResults.filter((r) => r.status === 'missing').map((r) => r.id)
  );
  const missingEchoIcons = echoDlResults.filter((r) => r.status === 'missing');

  // Keep only Echoes with a valid, downloaded icon
  const finalEchoes = echoes.filter((e) => !missingEchoIdSet.has(e.id));

  // Build final Sonata sets strictly from kept Echoes (so zero orphan sets remain)
  const usedSonataIds = new Set();
  for (const e of finalEchoes) {
    for (const sid of e.sonataSets) usedSonataIds.add(sid);
  }
  const finalSonataRecords = sonataRecords.filter((r) => usedSonataIds.has(r.data.id));
  const finalSonataSets = finalSonataRecords.map((r) => r.data);

  // Download Sonata icons for kept sets only
  console.log(`[scrape] Downloading ${finalSonataRecords.length} Sonata icons (concurrency ${CONCURRENCY})...`);
  const sonataDlResults = await runPool(finalSonataRecords, CONCURRENCY, async (rec) => {
    const dest = path.join(SONATA_IMG_DIR, `${rec.data.id}.webp`);
    const res = await downloadImageWithFallback([rec.sourceIcon], dest, forceImages);
    return { id: rec.data.id, ...res };
  });

  const missingSonataIcons = sonataDlResults.filter((r) => r.status === 'missing');
  if (missingSonataIcons.length > 0) {
    throw new Error(`Missing Sonata icons for active sets: ${missingSonataIcons.map((r) => r.id).join(', ')}`);
  }

  // Clean up any stale/orphan WebP files not referenced by final JSON
  for (const [dir, keepIds] of [
    [ECHOES_IMG_DIR, new Set(finalEchoes.map((e) => e.id))],
    [SONATA_IMG_DIR, new Set(finalSonataSets.map((s) => s.id))],
  ]) {
    const files = await fs.readdir(dir);
    for (const file of files) {
      if (!file.endsWith('.webp')) continue;
      const base = file.slice(0, -5);
      if (!keepIds.has(base)) {
        await fs.unlink(path.join(dir, file));
      }
    }
  }

  // Write JSON files
  await Promise.all([
    fs.writeFile(ECHOES_JSON_PATH, `${JSON.stringify(finalEchoes, null, 2)}\n`, 'utf8'),
    fs.writeFile(SONATA_JSON_PATH, `${JSON.stringify(finalSonataSets, null, 2)}\n`, 'utf8'),
  ]);

  // Verify zero broken/empty files
  const validEchoDl = echoDlResults.filter((r) => r.status !== 'missing');
  const sonataBytes = sonataDlResults.reduce((sum, r) => sum + r.bytes, 0);
  const echoBytes = validEchoDl.reduce((sum, r) => sum + r.bytes, 0);
  const sonataDownloaded = sonataDlResults.filter((r) => r.status === 'downloaded' || r.status === 'fallback').length;
  const echoDownloaded = validEchoDl.filter((r) => r.status === 'downloaded' || r.status === 'fallback').length;
  const echoFallbacks = validEchoDl.filter((r) => r.status === 'fallback');

  // Reconciliation stats
  const matchedWuthering = wuthering.ok
    ? finalEchoes.filter((e) => wuthering.nameSet.has(e.name.en.toLowerCase()))
    : [];
  const missingFromEncore = wuthering.ok
    ? wuthering.entries.filter((w) => !finalEchoes.some((e) => e.name.en.toLowerCase() === w.name.toLowerCase()))
    : [];
  const extraInEncore = wuthering.ok
    ? finalEchoes.filter((e) => !wuthering.nameSet.has(e.name.en.toLowerCase()))
    : [];

  // Distributions
  const byCost = {};
  const byClass = {};
  const byElement = {};
  for (const e of finalEchoes) {
    byCost[e.cost] = (byCost[e.cost] || 0) + 1;
    byClass[e.class] = (byClass[e.class] || 0) + 1;
    byElement[e.element] = (byElement[e.element] || 0) + 1;
  }

  console.log('\n=== Guechoes Scrape Reconciliation Summary ===');
  console.log(`Raw encore.moe entries:               ${stats.rawTotal}`);
  console.log(`  - Excluded Phantom skins/type:      ${stats.excludedPhantomTypeOrName}`);
  console.log(`  - Excluded raw MonsterInfo_* keys:  ${stats.excludedRawPlaceholder}`);
  console.log(`  - Excluded 6020xxx-6030xxx dupes:   ${stats.excludedEventOrResonatorRange}`);
  console.log(`  - Excluded other PhantomType===2:   ${stats.excludedNonPlayablePhantomType2}`);
  console.log(`  - Deduplicated duplicate names:     ${stats.deduplicatedCount}`);
  console.log(`  - Excluded unreleased (404 icon):   ${missingEchoIcons.length}`);
  console.log(`  - Restored via wuthering.gg check:  ${stats.restoredFromWuthering.length} (${stats.restoredFromWuthering.map((x) => x.name).join(', ')})`);
  console.log(`Final kept playable Echoes:           ${finalEchoes.length}`);
  console.log(`Final unique Sonata Sets:             ${finalSonataSets.length} (dropped ${sonataRecords.length - finalSonataSets.length} unreleased-only sets)`);
  if (wuthering.ok) {
    console.log(`wuthering.gg playable Echoes:         ${wuthering.entries.length}`);
    console.log(`  - Matched between both sources:     ${matchedWuthering.length} / ${wuthering.entries.length}`);
    console.log(`  - Missing from encore.moe:          ${missingFromEncore.length}`);
    console.log(`  - Newer in encore.moe (with icon):  ${extraInEncore.length}`);
  }
  console.log(`Cost distribution:                    ${JSON.stringify(byCost)}`);
  console.log(`Class distribution:                   ${JSON.stringify(byClass)}`);
  console.log(`Element distribution:                 ${JSON.stringify(byElement)}`);
  console.log(`Element fallback to Physical:         ${elementFallbackCount}`);
  console.log(`Nightmare variants:                   ${finalEchoes.filter((e) => e.isNightmare).length}`);
  console.log(`Sonata icons:                         ${sonataDlResults.length} (${sonataDownloaded} downloaded, ${missingSonataIcons.length} missing, ${(sonataBytes / 1024).toFixed(1)} KB total)`);
  console.log(`Echo icons:                           ${validEchoDl.length} (${echoDownloaded} downloaded, ${echoFallbacks.length} fallback, 0 broken in output, ${(echoBytes / 1024 / 1024).toFixed(2)} MB total)`);
  if (echoFallbacks.length > 0) {
    console.log(`  - Fallback icons used:              ${echoFallbacks.map((r) => `${r.id} (${path.basename(r.url)})`).join(', ')}`);
  }
  if (missingEchoIcons.length > 0) {
    console.log(`  - Unreleased 404 icons skipped:     ${missingEchoIcons.map((r) => r.id).join(', ')}`);
  }
  console.log('Localization note: name.id uses EN fallback (no valid ID translations on encore.moe or wuthering.gg).');
}

main().catch((err) => {
  console.error('[scrape] Fatal error:', err);
  process.exit(1);
});
