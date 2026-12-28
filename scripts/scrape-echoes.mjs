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
 * - `region`, `version`, and verified element overrides (`ELEMENT_OVERRIDES`, `ECHO_METADATA`,
 *   `SONATA_VERSIONS`) are maintained explicitly in this script (with fallback to existing JSON
 *   metadata for newly added entries) so re-running the scrape never loses verified data.
 * - Pass `--apply-metadata` to apply `ELEMENT_OVERRIDES`, `ECHO_METADATA`, and `SONATA_VERSIONS`
 *   directly to the existing `src/data/*.json` files offline without fetching upstream APIs.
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
const ENCORE_ECHO_DETAIL_URL = 'https://api-v2.encore.moe/api/en/echo/';
const WUTHERING_ECHO_URL = 'https://wuthering.gg/echos';
const WUTHERING_DETAIL_URL = 'https://wuthering.gg/echos/';

const CACHE_DIR = path.join(__dirname, '.cache');
const WUTHERING_DETAIL_CACHE = path.join(CACHE_DIR, 'wuthering-details');
const ENCORE_DETAIL_CACHE = path.join(CACHE_DIR, 'encore-details');

const ECHOES_JSON_PATH = path.join(ROOT, 'src', 'data', 'echoes.json');
const SONATA_JSON_PATH = path.join(ROOT, 'src', 'data', 'sonata-sets.json');
const ECHOES_IMG_DIR = path.join(ROOT, 'public', 'images', 'echoes');
const SONATA_IMG_DIR = path.join(ROOT, 'public', 'images', 'sonata');

const CONCURRENCY = 6;
const RETRY_LIMIT = 3;
const RETRY_BASE_MS = 400;

const ELEMENT_LIST = ['Glacio', 'Fusion', 'Electro', 'Aero', 'Spectro', 'Havoc', 'Physical'];
const VALID_ELEMENTS = new Set(ELEMENT_LIST);
const ELEMENT_ALT = ELEMENT_LIST.join('|');

// Confirmed upstream icon mismatches on encore.moe (e.g., IconMonsterGoods_121 points to Violet-Feathered Heron,
// IconMonsterGoods_071 points to Zig Zag). Override with the verified 256×256 WebP IconMonsterHead URLs.
const ICON_OVERRIDES = {
  'cuddle-wuddle': [
    'https://api-v2.encore.moe/resource/Data/Game/Aki/UI/UIResources/Common/Image/IconMonsterHead/T_IconMonsterHead_32030_UI.webp',
    'https://wuthering.gg/images/iconmonstergoods/T_IconMonsterGoods160_32030_UI.png',
  ],
  'lottie-lost': [
    'https://api-v2.encore.moe/resource/Data/Game/Aki/UI/UIResources/Common/Image/IconMonsterHead/T_IconMonsterHead_31046_UI.webp',
    'https://wuthering.gg/images/iconmonstergoods/T_IconMonsterGoods160_31046_UI.png',
  ],
};

// Verified element overrides that must survive re-scrapes:
// - Nightmare: Baby Viridblaze Saurian deals Fusion DMG (upstream scrape misattributed Spectro).
// - Nightmare: Kelpie deals dual Glacio & Aero DMG (`element` = primary 'Glacio', `elements` = ['Glacio', 'Aero']).
const ELEMENT_OVERRIDES = {
  'nightmare-baby-viridblaze-saurian': ['Fusion'],
  'nightmare-kelpie': ['Glacio', 'Aero'],
};

// Verified debut patch versions for all 37 Sonata sets (Wuthering Waves Wiki / patch notes).
const SONATA_VERSIONS = {
  'freezing-frost': '1.0',
  'molten-rift': '1.0',
  'void-thunder': '1.0',
  'sierra-gale': '1.0',
  'celestial-light': '1.0',
  'havoc-eclipse': '1.0',
  'rejuvenating-glow': '1.0',
  'moonlit-clouds': '1.0',
  'lingering-tunes': '1.0',
  'frosty-resolve': '2.0',
  'eternal-radiance': '2.0',
  'midnight-veil': '2.0',
  'empyrean-anthem': '2.0',
  'tidebreaking-courage': '2.0',
  'gusts-of-welkin': '2.2',
  'windward-pilgrimage': '2.4',
  'flaming-clawprint': '2.4',
  'dream-of-the-lost': '2.5',
  'crown-of-valor': '2.6',
  'law-of-harmony': '2.6',
  'flamewings-shadow': '2.7',
  'thread-of-severed-fate': '2.8',
  'pact-of-neonlight-leap': '3.0',
  'halo-of-starry-radiance': '3.0',
  'rite-of-gilded-revelation': '3.0',
  'trailblazing-star': '3.1',
  'chromatic-foam': '3.1',
  'sound-of-true-name': '3.1',
  'wishes-of-quiet-snowfall': '3.3',
  'reel-of-spliced-memories': '3.3',
  'shadow-of-shattered-dreams': '3.4',
  'song-of-feathered-trace': '3.5',
  'heart-of-evils-purge': '3.5',
  'lamp-of-nether-road': '3.5',
  'heart-of-sworn-vigil': '3.7',
  'flash-of-electric-reflection': '3.7',
  'flower-of-tinged-yearning': '3.7',
};

// Verified major region & debut patch version for all 187 playable Echoes.
// Regions: Huanglong (1.0 Jinzhou, 1.1 Mt. Firmament), Black Shores (1.3 Archipelago, 2.8 Chronorift Metropolis),
// Rinascita (2.0-2.7 Ragunna/Riccioli/Avinoleum/Septimont/Fabricatorium/Sanguis Plateaus),
// Lahai-Roi (3.0-3.4 Startorch Academy/Roya Frostlands/Dimmr Plains/Etching Plains),
// Mengzhou (3.5-3.7 Land of Xuanfang/Ren Realm/Simulacrum Nexus of Mengzhou).
const ECHO_METADATA_GROUPS = [
  {
    region: 'Huanglong',
    version: '1.0',
    ids: [
      'aero-predator',
      'baby-roseshroom',
      'baby-viridblaze-saurian',
      'chirpuff',
      'cruisewing',
      'diamondclaw',
      'electro-predator',
      'excarat',
      'fission-junrock',
      'fusion-dreadmane',
      'fusion-prism',
      'fusion-warrior',
      'glacio-predator',
      'glacio-prism',
      'gulpuff',
      'havoc-prism',
      'havoc-warrior',
      'hoartoise',
      'hooscamp',
      'sabyr-boar',
      'snip-snap',
      'spectro-prism',
      'tick-tack',
      'traffic-illuminator',
      'vanguard-junrock',
      'whiff-whaff',
      'zig-zag',
      'autopuppet-scout',
      'carapace',
      'chasm-guardian',
      'cyan-feathered-heron',
      'flautist',
      'havoc-dreadmane',
      'hoochief',
      'rocksteady-guardian',
      'roseshroom',
      'spearback',
      'stonewall-bracer',
      'tambourinist',
      'violet-feathered-heron',
      'viridblaze-saurian',
      'bell-borne-geochelone',
      'crownless',
      'dreamless',
      'feilian-beringal',
      'impermanence-heron',
      'inferno-rider',
      'lampylumen-myriad',
      'mech-abomination',
      'mourning-aix',
      'tempest-mephis',
      'thundering-mephis',
    ],
  },
  {
    region: 'Huanglong',
    version: '1.1',
    ids: [
      'clang-bang',
      'dwarf-cassowary',
      'lava-larva',
      'glacio-dreadmane',
      'lightcrusher',
      'lumiscale-construct',
      'jue',
    ],
  },
  {
    region: 'Black Shores',
    version: '1.3',
    ids: ['fallacy-of-no-return'],
  },
  {
    region: 'Rinascita',
    version: '2.0',
    ids: [
      'chest-mimic',
      'chop-chop-headless',
      'chop-chop-leftless',
      'chop-chop-rightless',
      'diggy-duggy',
      'fae-ignis',
      'frostscourge-stalker',
      'galescourge-stalker',
      'hocus-pocus',
      'lottie-lost',
      'nimbus-wraith',
      'voltscourge-stalker',
      'abyssal-gladius',
      'abyssal-mercator',
      'abyssal-patricius',
      'chop-chop',
      'cuddle-wuddle',
      'diurnus-knight',
      'nocturnus-knight',
      'questless-knight',
      'vitreum-dancer',
      'dragon-of-dirge',
      'hecate',
      'lorelei',
      'sentry-construct',
      'nightmare-crownless',
      'nightmare-feilian-beringal',
      'nightmare-impermanence-heron',
      'nightmare-inferno-rider',
      'nightmare-mourning-aix',
      'nightmare-tempest-mephis',
      'nightmare-thundering-mephis',
    ],
  },
  {
    region: 'Rinascita',
    version: '2.1',
    ids: [
      'aero-prism',
      'calcified-junrock',
      'golden-junrock',
      'hurriclaw',
      'rage-against-the-statue',
    ],
  },
  {
    region: 'Rinascita',
    version: '2.2',
    ids: [
      'aero-drake',
      'electro-drake',
      'glacio-drake',
      'la-guardia',
      'sacerdos',
      'sagittario',
      'capitaneus',
      'nightmare-lampylumen-myriad',
      'reminiscence-fleurdelys',
    ],
  },
  {
    region: 'Rinascita',
    version: '2.4',
    ids: [
      'devotees-flesh',
      'fusion-drake',
      'havoc-drake',
      'spectro-drake',
      'kerasaur',
      'pilgrims-shell',
      'lioness-of-glory',
      'nightmare-kelpie',
    ],
  },
  {
    region: 'Rinascita',
    version: '2.5',
    ids: [
      'reminiscence-fenrico',
      'nightmare-hecate',
      'nightmare-tambourinist',
      'nightmare-glacio-predator',
      'nightmare-havoc-warrior',
    ],
  },
  {
    region: 'Rinascita',
    version: '2.6',
    ids: [
      'the-false-sovereign',
      'lady-of-the-sea',
      'corrosaurus',
      'nightmare-aero-predator',
      'nightmare-electro-predator',
      'nightmare-violet-feathered-heron',
      'nightmare-chirpuff',
      'nightmare-gulpuff',
      'nightmare-cyan-feathered-heron',
    ],
  },
  {
    region: 'Rinascita',
    version: '2.7',
    ids: [
      'reminiscence-threnodian-leviathan',
      'nightmare-viridblaze-saurian',
      'nightmare-baby-viridblaze-saurian',
      'nightmare-baby-roseshroom',
    ],
  },
  {
    region: 'Black Shores',
    version: '2.8',
    ids: [
      'nightmare-tick-tack',
      'nightmare-dwarf-cassowary',
      'nightmare-roseshroom',
    ],
  },
  {
    region: 'Lahai-Roi',
    version: '3.0',
    ids: [
      'hyvatia',
      'reactor-husk',
      'twin-nova-nebulous-cannon',
      'twin-nova-collapsar-blade',
      'flora-reindeer',
      'mining-reindeer',
      'ironhoof',
      'sabercat-reaver',
      'sabercat-prowler',
      'spacetrek-explorer',
      'frostbite-coleoid',
      'windlash-coleoid',
      'flora-drone',
      'mining-drone',
      'geospider-s4',
      'zip-zap',
      'tremor-warrior',
    ],
  },
  {
    region: 'Lahai-Roi',
    version: '3.1',
    ids: [
      'sigillum',
      'nameless-explorer',
      'reminiscence-kronaclaw',
      'kronablight',
      'glommoth',
      'iceglint-dancer',
      'shadow-stepper',
    ],
  },
  {
    region: 'Lahai-Roi',
    version: '3.3',
    ids: [
      'voidwing-moth',
      'reminiscence-denia',
      'reminiscence-threnodian-voidborne-construct',
    ],
  },
  {
    region: 'Lahai-Roi',
    version: '3.4',
    ids: ['reminiscence-nightmare-adam-smasher'],
  },
  {
    region: 'Mengzhou',
    version: '3.5',
    ids: [
      'aureate-picket',
      'porcelain-picket',
      'stone-picket',
      'fog-lionarch-body',
      'fog-lionarch-head',
      'fog-lionarch',
      'forbidden-bastion',
      'kernel-puppet-anger',
      'kernel-puppet-fright',
      'kernel-puppet-grief',
      'kernel-puppet-joy',
      'kernel-puppet-reflection',
      'kernel-puppet-worry',
      'smiter',
      'smolder',
      'myriad-snare-rustfire-chassis',
      'thousand-puppet-pavilion',
    ],
  },
  {
    region: 'Mengzhou',
    version: '3.6',
    ids: ['calamity-effigy'],
  },
  {
    region: 'Mengzhou',
    version: '3.7',
    ids: [
      'bloomburst-puppet',
      'jade-nether-serpent',
      'formrender',
      'skywatch-lancer',
      'soulfrayer',
      'reminiscence-suhsin-the-inevitable',
    ],
  },
];

const ECHO_METADATA = Object.fromEntries(
  ECHO_METADATA_GROUPS.flatMap(({ region, version, ids }) =>
    ids.map((id) => [id, { region, version }])
  )
);

async function loadExistingMetadata() {
  const existingEchoMeta = new Map();
  const existingSonataVersion = new Map();
  try {
    const raw = JSON.parse(await fs.readFile(ECHOES_JSON_PATH, 'utf8'));
    if (Array.isArray(raw)) {
      for (const e of raw) {
        if (e?.id) {
          existingEchoMeta.set(e.id, {
            region: e.region || '',
            version: e.version || '',
          });
        }
      }
    }
  } catch {
    // No existing echoes.json yet
  }
  try {
    const raw = JSON.parse(await fs.readFile(SONATA_JSON_PATH, 'utf8'));
    if (Array.isArray(raw)) {
      for (const s of raw) {
        if (s?.id && s.version) {
          existingSonataVersion.set(s.id, s.version);
        }
      }
    }
  } catch {
    // No existing sonata-sets.json yet
  }
  return { existingEchoMeta, existingSonataVersion };
}

function resolveEchoElements(id, scrapedElement) {
  const override = ELEMENT_OVERRIDES[id];
  if (Array.isArray(override) && override.length > 0) {
    for (const el of override) {
      if (!VALID_ELEMENTS.has(el)) {
        throw new Error(`Invalid element override "${el}" for Echo "${id}"`);
      }
    }
    return [...override];
  }
  return [scrapedElement];
}

function resolveEchoMeta(id, existingEchoMeta) {
  const curated = ECHO_METADATA[id];
  const fallback = existingEchoMeta.get(id);
  return {
    region: curated?.region || fallback?.region || '',
    version: curated?.version || fallback?.version || '',
  };
}

function resolveSonataVersion(id, existingSonataVersion) {
  return SONATA_VERSIONS[id] || existingSonataVersion.get(id) || '';
}

async function applyMetadataOffline() {
  const [echoesRaw, sonatasRaw] = await Promise.all([
    fs.readFile(ECHOES_JSON_PATH, 'utf8'),
    fs.readFile(SONATA_JSON_PATH, 'utf8'),
  ]);
  const existingEchoes = JSON.parse(echoesRaw);
  const existingSonatas = JSON.parse(sonatasRaw);
  const { existingEchoMeta, existingSonataVersion } = await loadExistingMetadata();

  const updatedEchoes = existingEchoes.map((e) => {
    const attributes = resolveEchoElements(e.id, e.attribute ?? e.element);
    const meta = resolveEchoMeta(e.id, existingEchoMeta);
    return {
      id: e.id,
      name: e.name,
      cost: e.cost,
      class: e.class,
      attribute: attributes[0],
      attributes,
      sonataSets: e.sonataSets,
      region: meta.region,
      version: meta.version,
      image: e.image,
      ...(e.isNightmare ? { isNightmare: true } : {}),
      ...(e.variantOf ? { variantOf: e.variantOf } : {}),
    };
  });

  const updatedSonatas = existingSonatas.map((s) => ({
    ...s,
    version: resolveSonataVersion(s.id, existingSonataVersion),
  }));

  await Promise.all([
    fs.writeFile(ECHOES_JSON_PATH, `${JSON.stringify(updatedEchoes, null, 2)}\n`, 'utf8'),
    fs.writeFile(SONATA_JSON_PATH, `${JSON.stringify(updatedSonatas, null, 2)}\n`, 'utf8'),
  ]);

  console.log(
    `[scrape] Applied offline overrides & metadata to ${updatedEchoes.length} Echoes and ${updatedSonatas.length} Sonata sets.`
  );
}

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

function normalizeElementName(raw) {
  const cap = String(raw || '').trim();
  const match = ELEMENT_LIST.find((e) => e.toLowerCase() === cap.toLowerCase());
  return match || null;
}

/**
 * Extract the dealt damage attribute(s) from Echo Ability text.
 * We intentionally ignore "X DMG Bonus" / "increases X DMG" buff clauses first,
 * and prefer explicit numeric damage hits like "129.60% Aero DMG".
 */
function extractElementsFromAbilityText(rawText) {
  const text = decodeHtml(String(rawText || '').replace(/<br\s*\/?>/gi, ' ')).replace(/\s+/g, ' ').trim();
  if (!text) return { elements: [], method: 'none', text: '' };

  // 1) Most reliable: percentage damage hit, not followed by "Bonus"
  const dmgNumRegex = new RegExp(`\\d+(?:\\.\\d+)?%\\s*(?:of\\s+[\\w'’]+\\s+)?(${ELEMENT_ALT})\\s+DMG\\b(?!\\s*Bonus)`, 'gi');
  const dmgMatches = new Set();
  for (const m of text.matchAll(dmgNumRegex)) {
    const el = normalizeElementName(m[1]);
    if (el) dmgMatches.add(el);
  }
  if (dmgMatches.size > 0) {
    return { elements: [...dmgMatches], method: 'percent-dmg', text };
  }

  // 2) Next: "deal(s/ing) ... <Element> DMG" (excluding DMG Bonus)
  const dealRegex = new RegExp(`(?:deal(?:s|ing)?|inflict(?:s|ing)?)[^.]{0,100}?\\b(${ELEMENT_ALT})\\s+DMG\\b(?!\\s*Bonus)`, 'gi');
  const dealMatches = new Set();
  for (const m of text.matchAll(dealRegex)) {
    const el = normalizeElementName(m[1]);
    if (el) dealMatches.add(el);
  }
  if (dealMatches.size > 0) {
    return { elements: [...dealMatches], method: 'deal-dmg', text };
  }

  // 3) Next: any "<Element> DMG" not followed by Bonus / RES / Taken (or fallback to Bonus)
  const anyDmgRegex = new RegExp(`\\b(${ELEMENT_ALT})\\s+DMG\\b(?!\\s*(?:Bonus|RES|reduction))`, 'gi');
  const anyMatches = new Set();
  for (const m of text.matchAll(anyDmgRegex)) {
    const el = normalizeElementName(m[1]);
    if (el) anyMatches.add(el);
  }
  if (anyMatches.size > 0) {
    return { elements: [...anyMatches], method: 'any-dmg', text };
  }

  // 4) Pure buff/utility Echo: look for "<Element> DMG Bonus"
  const bonusRegex = new RegExp(`\\b(${ELEMENT_ALT})\\s+DMG\\s+Bonus\\b`, 'gi');
  const bonusMatches = new Set();
  for (const m of text.matchAll(bonusRegex)) {
    const el = normalizeElementName(m[1]);
    if (el) bonusMatches.add(el);
  }
  if (bonusMatches.size > 0) {
    return { elements: [...bonusMatches], method: 'buff-bonus', text };
  }

  // 5) Fallback: mention of element keyword
  const bareRegex = new RegExp(`\\b(${ELEMENT_ALT})\\b`, 'gi');
  const bareMatches = new Set();
  for (const m of text.matchAll(bareRegex)) {
    const el = normalizeElementName(m[1]);
    if (el) bareMatches.add(el);
  }
  if (bareMatches.size > 0) {
    return { elements: [...bareMatches], method: 'bare-keyword', text };
  }

  return { elements: [], method: 'none', text };
}

function isNightmareEcho(name) {
  return /\bnightmare\b/i.test(String(name || ''));
}

async function fetchCachedText(url, cachePath, label, force = false) {
  if (!force) {
    try {
      return await fs.readFile(cachePath, 'utf8');
    } catch {
      // Cache miss
    }
  }
  const res = await fetchWithRetry(url, label);
  const text = await res.text();
  await fs.writeFile(cachePath, text, 'utf8');
  return text;
}

function parseWutheringDetail(html) {
  const clsMatch = html.match(/(Common|Elite|Overlord|Calamity)\s+Class/i);
  const abilMatch = html.match(/Echo Ability[\s\S]*?(?:Possible Sonata Effect|<\/section>)/i);
  const abilityText = abilMatch
    ? decodeHtml(abilMatch[0].replace(/^[\s\S]*?Echo Ability/i, '').replace(/Possible Sonata Effect[\s\S]*$/i, ''))
        .replace(/\s+/g, ' ')
        .trim()
    : '';
  return {
    class: clsMatch ? clsMatch[1][0].toUpperCase() + clsMatch[1].slice(1).toLowerCase() : null,
    abilityText,
  };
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

async function fetchWutheringCatalog() {
  try {
    const res = await fetchWithRetry(WUTHERING_ECHO_URL, 'wuthering.gg/echos');
    const html = await res.text();
    const cardMatches = [
      ...html.matchAll(/<a[^>]+href="\/echos\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
    ];
    const entries = cardMatches.map((m) => {
      const slug = m[1].trim();
      const inner = m[2];
      const nameMatch = inner.match(/<div class="name"[^>]*>([\s\S]*?)<\/div>/i);
      const costMatch = inner.match(/<div class="cost"[^>]*>\s*(\d+)\s*<\/div>/i);
      const sonataMatches = [...inner.matchAll(/class="fet\s+f\d+"[\s\S]*?alt="([^"]+)"/gi)];
      return {
        slug,
        name: decodeHtml(nameMatch?.[1] || ''),
        cost: costMatch ? Number(costMatch[1]) : null,
        sonataNames: sonataMatches.map((s) => decodeHtml(s[1])),
      };
    });
    const byName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));
    return {
      ok: true,
      entries,
      byName,
      nameSet: new Set(byName.keys()),
    };
  } catch (err) {
    console.warn(`[warn] Could not fetch wuthering.gg cross-check: ${err.message}`);
    return { ok: false, entries: [], byName: new Map(), nameSet: new Set() };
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

function selectPlayableEchoes(rawEchoes, wutheringNameSet, includeNightmare = false) {
  const stats = {
    rawTotal: rawEchoes.length,
    excludedPhantomTypeOrName: 0,
    excludedRawPlaceholder: 0,
    excludedEventOrResonatorRange: 0,
    excludedNonPlayablePhantomType2: 0,
    excludedNightmare: 0,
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

    if (!includeNightmare && isNightmareEcho(name)) {
      stats.excludedNightmare++;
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
  if (process.argv.includes('--apply-metadata')) {
    await applyMetadataOffline();
    return;
  }

  const forceImages = process.argv.includes('--force-images');
  const forceDetails = process.argv.includes('--force-details');
  const excludeNightmare = process.argv.includes('--exclude-nightmare');
  const includeNightmare = !excludeNightmare;

  const { existingEchoMeta, existingSonataVersion } = await loadExistingMetadata();

  await Promise.all([
    fs.mkdir(WUTHERING_DETAIL_CACHE, { recursive: true }),
    fs.mkdir(ENCORE_DETAIL_CACHE, { recursive: true }),
  ]);

  console.log(
    `[scrape] Fetching encore.moe echo API and wuthering.gg/echos (includeNightmare=${includeNightmare})...`
  );
  const [encoreRes, wuthering] = await Promise.all([
    fetchWithRetry(ENCORE_ECHO_URL, 'api-v2.encore.moe/api/en/echo'),
    fetchWutheringCatalog(),
  ]);

  const encoreJson = await encoreRes.json();
  const rawEchoes = Array.isArray(encoreJson?.Echo) ? encoreJson.Echo : [];
  if (rawEchoes.length === 0) {
    throw new Error('encore.moe response did not contain a non-empty Echo array.');
  }

  const { echoes: keptRaw, stats } = selectPlayableEchoes(
    rawEchoes,
    wuthering.nameSet,
    includeNightmare
  );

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
          version: resolveSonataVersion(slug, existingSonataVersion),
          ...(pieceBonus ? { pieceBonus } : {}),
        };
        sonataById.set(slug, { data: setObj, sourceIcon: fg.Icon, sourceId: fg.Id });
      }
    }
  }

  // Sort sonata sets deterministically by encore.moe FetterGroup Id ascending
  const sonataRecords = [...sonataById.values()].sort((a, b) => a.sourceId - b.sourceId);

  // Build echo slug lookup for Nightmare variantOf linking
  const allSlugs = new Set(keptRaw.map((e) => slugify(e.Name)));

  // Fetch wuthering.gg detail pages & encore.moe detail JSON to extract real Echo Ability damage element
  console.log(
    `[scrape] Fetching Echo Ability details for ${keptRaw.length} Echoes (cached under scripts/.cache/)...`
  );
  const detailAudit = {
    sourceWg: 0,
    sourceEncore: 0,
    sourceListFallback: 0,
    multiElement: [],
    noDamageElement: [],
    wgVsEncoreMismatch: [],
    costMismatch: [],
    classMismatch: [],
    sonataMismatch: [],
    changedFromEncoreList: 0,
  };

  const echoesRecords = await runPool(keptRaw, CONCURRENCY, async (item) => {
    const nameEn = String(item.Name).trim();
    const id = slugify(nameEn);
    const rarityInfo = RARITY_MAP[item.Rarity];
    if (!rarityInfo) {
      throw new Error(`Unknown Rarity=${item.Rarity} for Echo "${nameEn}" (Id=${item.Id})`);
    }

    const wgEntry = wuthering.byName.get(nameEn.toLowerCase());
    let wgDetail = null;
    let wgParsed = { elements: [], method: 'none', text: '' };
    if (wgEntry) {
      try {
        const html = await fetchCachedText(
          `${WUTHERING_DETAIL_URL}${wgEntry.slug}`,
          path.join(WUTHERING_DETAIL_CACHE, `${wgEntry.slug}.html`),
          `wuthering.gg/echos/${wgEntry.slug}`,
          forceDetails
        );
        wgDetail = parseWutheringDetail(html);
        wgParsed = extractElementsFromAbilityText(wgDetail.abilityText);
      } catch (err) {
        console.warn(`[warn] Could not fetch wuthering.gg detail for ${nameEn}: ${err.message}`);
      }
    }

    let encParsed = { elements: [], method: 'none', text: '' };
    try {
      const encText = await fetchCachedText(
        `${ENCORE_ECHO_DETAIL_URL}${item.Id}`,
        path.join(ENCORE_DETAIL_CACHE, `${item.Id}.json`),
        `encore.moe/api/en/echo/${item.Id}`,
        forceDetails
      );
      const encDetail = JSON.parse(encText);
      const skillText = [encDetail?.Skill?.DescriptionEx, encDetail?.Skill?.SimplyDescription]
        .filter(Boolean)
        .join(' ');
      encParsed = extractElementsFromAbilityText(skillText);
    } catch (err) {
      console.warn(`[warn] Could not fetch encore.moe detail for ${nameEn}: ${err.message}`);
    }

    // Determine real element: prefer wuthering.gg Echo Ability text, then encore.moe Skill text, else raw list
    let element;
    let chosenParsed;
    if (wgParsed.elements.length > 0) {
      element = wgParsed.elements[0];
      chosenParsed = wgParsed;
      detailAudit.sourceWg++;
    } else if (encParsed.elements.length > 0) {
      element = encParsed.elements[0];
      chosenParsed = encParsed;
      detailAudit.sourceEncore++;
    } else {
      const rawName = normalizeElementName(item.Element?.Name);
      element = rawName || 'Physical';
      chosenParsed = { elements: [], method: 'list-fallback', text: wgDetail?.abilityText || encParsed.text };
      detailAudit.sourceListFallback++;
      detailAudit.noDamageElement.push({ name: nameEn, fallback: element, snippet: (chosenParsed.text || '').slice(0, 140) });
    }

    if (chosenParsed.elements.length > 1) {
      detailAudit.multiElement.push({
        name: nameEn,
        picked: element,
        all: chosenParsed.elements,
        method: chosenParsed.method,
      });
    }

    if (
      wgParsed.elements.length > 0 &&
      encParsed.elements.length > 0 &&
      wgParsed.elements[0] !== encParsed.elements[0]
    ) {
      detailAudit.wgVsEncoreMismatch.push({
        name: nameEn,
        wg: wgParsed.elements,
        encore: encParsed.elements,
      });
    }

    const rawListElement = normalizeElementName(item.Element?.Name);
    if (rawListElement && rawListElement !== element) {
      detailAudit.changedFromEncoreList++;
    }

    // Cross-check Cost, Class, Sonata Sets against wuthering.gg
    let sonataSetIds = [
      ...new Set(
        (item.FetterGroups || [])
          .map((fg) => fgIdToSlug.get(fg.Id))
          .filter(Boolean)
      ),
    ];

    if (wgEntry) {
      if (wgEntry.cost !== null && wgEntry.cost !== rarityInfo.cost) {
        detailAudit.costMismatch.push({ name: nameEn, encore: rarityInfo.cost, wg: wgEntry.cost });
      }
      if (wgDetail?.class && wgDetail.class !== rarityInfo.class) {
        detailAudit.classMismatch.push({ name: nameEn, encore: rarityInfo.class, wg: wgDetail.class });
      }
      const wgSonataSlugs = [...new Set(wgEntry.sonataNames.map((n) => slugify(n)).filter(Boolean))].sort();
      const encSonataSlugs = [...sonataSetIds].sort();
      if (wgSonataSlugs.join(',') !== encSonataSlugs.join(',')) {
        detailAudit.sonataMismatch.push({
          name: nameEn,
          encore: encSonataSlugs,
          wg: wgSonataSlugs,
          resolution: 'used wuthering.gg',
        });
        // Prefer wuthering.gg's verified live Sonata pool when encore.moe has stale placeholder sets
        if (wgSonataSlugs.every((slug) => sonataById.has(slug))) {
          sonataSetIds = [...new Set(wgEntry.sonataNames.map((n) => slugify(n)).filter(Boolean))];
        }
      }
    }

    const isNightmare = isNightmareEcho(nameEn);
    let variantOf;
    if (/^Nightmare:\s*/i.test(nameEn)) {
      const baseSlug = slugify(nameEn.replace(/^Nightmare:\s*/i, ''));
      if (allSlugs.has(baseSlug)) {
        variantOf = baseSlug;
      }
    }

    const attributes = resolveEchoElements(id, element);
    const meta = resolveEchoMeta(id, existingEchoMeta);

    const echoObj = {
      id,
      name: {
        en: nameEn,
        id: nameEn, // EN fallback (no ID translations on encore.moe or wuthering.gg)
      },
      cost: rarityInfo.cost,
      class: rarityInfo.class,
      attribute: attributes[0],
      attributes,
      sonataSets: sonataSetIds,
      region: meta.region,
      version: meta.version,
      image: `/images/echoes/${id}.webp`,
      ...(isNightmare ? { isNightmare: true } : {}),
      ...(variantOf ? { variantOf } : {}),
    };

    const overrideIcons = ICON_OVERRIDES[id];
    return {
      data: echoObj,
      sourceIcons: overrideIcons
        ? [...overrideIcons, item.Icon, item.IconMiddle, item.IconSmall].filter(Boolean)
        : [item.Icon, item.IconMiddle, item.IconSmall].filter(Boolean),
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
  const wgComparable = wuthering.ok
    ? wuthering.entries.filter((w) => includeNightmare || !isNightmareEcho(w.name))
    : [];
  const matchedWuthering = wuthering.ok
    ? finalEchoes.filter((e) => wgComparable.some((w) => w.name.toLowerCase() === e.name.en.toLowerCase()))
    : [];
  const missingFromEncore = wuthering.ok
    ? wgComparable.filter((w) => !finalEchoes.some((e) => e.name.en.toLowerCase() === w.name.toLowerCase()))
    : [];
  const extraInEncore = wuthering.ok
    ? finalEchoes.filter((e) => !wgComparable.some((w) => w.name.toLowerCase() === e.name.en.toLowerCase()))
    : [];

  // Distributions
  const byCost = {};
  const byClass = {};
  const byAttribute = {};
  const byRegion = {};
  const byVersion = {};
  const bySonataCount = {};
  for (const e of finalEchoes) {
    byCost[e.cost] = (byCost[e.cost] || 0) + 1;
    byClass[e.class] = (byClass[e.class] || 0) + 1;
    byAttribute[e.attribute] = (byAttribute[e.attribute] || 0) + 1;
    byRegion[e.region || '(empty)'] = (byRegion[e.region || '(empty)'] || 0) + 1;
    byVersion[e.version || '(empty)'] = (byVersion[e.version || '(empty)'] || 0) + 1;
    bySonataCount[e.sonataSets.length] = (bySonataCount[e.sonataSets.length] || 0) + 1;
  }

  console.log('\n=== Guechoes Scrape Reconciliation Summary ===');
  console.log(`Raw encore.moe entries:               ${stats.rawTotal}`);
  console.log(`  - Excluded Phantom skins/type:      ${stats.excludedPhantomTypeOrName}`);
  console.log(`  - Excluded Nightmare variants:      ${stats.excludedNightmare} (includeNightmare=${includeNightmare})`);
  console.log(`  - Excluded raw MonsterInfo_* keys:  ${stats.excludedRawPlaceholder}`);
  console.log(`  - Excluded 6020xxx-6030xxx dupes:   ${stats.excludedEventOrResonatorRange}`);
  console.log(`  - Excluded other PhantomType===2:   ${stats.excludedNonPlayablePhantomType2}`);
  console.log(`  - Deduplicated duplicate names:     ${stats.deduplicatedCount}`);
  console.log(`  - Excluded unreleased (404 icon):   ${missingEchoIcons.length}`);
  console.log(`  - Restored via wuthering.gg check:  ${stats.restoredFromWuthering.length} (${stats.restoredFromWuthering.map((x) => x.name).join(', ')})`);
  console.log(`Final kept playable Echoes:           ${finalEchoes.length}`);
  console.log(`Final unique Sonata Sets:             ${finalSonataSets.length} (dropped ${sonataRecords.length - finalSonataSets.length} unused sets)`);
  if (wuthering.ok) {
    console.log(`wuthering.gg comparable Echoes:       ${wgComparable.length} (of ${wuthering.entries.length} total)`);
    console.log(`  - Matched between both sources:     ${matchedWuthering.length} / ${wgComparable.length}`);
    console.log(`  - Missing from encore.moe:          ${missingFromEncore.length}${missingFromEncore.length ? ' (' + missingFromEncore.map((x) => x.name).join(', ') + ')' : ''}`);
    console.log(`  - Newer in encore.moe (with icon):  ${extraInEncore.length}`);
  }
  console.log(`Cost distribution:                    ${JSON.stringify(byCost)}`);
  console.log(`Class distribution:                   ${JSON.stringify(byClass)}`);
  console.log(`Attribute distribution (from ability): ${JSON.stringify(byAttribute)}`);
  console.log(`Region distribution:                  ${JSON.stringify(byRegion)}`);
  console.log(`Version distribution:                 ${JSON.stringify(byVersion)}`);
  console.log(`Sonata count per Echo:                ${JSON.stringify(bySonataCount)}`);
  console.log('\n--- Element & Cross-Check Audit ---');
  console.log(`  - Element from wuthering.gg text:   ${detailAudit.sourceWg}`);
  console.log(`  - Element from encore.moe text:     ${detailAudit.sourceEncore}`);
  console.log(`  - Element fallback to list API:     ${detailAudit.sourceListFallback}`);
  console.log(`  - Corrected vs encore list Element: ${detailAudit.changedFromEncoreList}`);
  console.log(`  - Cost mismatches (encore vs wg):   ${detailAudit.costMismatch.length}`);
  if (detailAudit.costMismatch.length) console.log('   ', JSON.stringify(detailAudit.costMismatch));
  console.log(`  - Class mismatches (encore vs wg):  ${detailAudit.classMismatch.length}`);
  if (detailAudit.classMismatch.length) console.log('   ', JSON.stringify(detailAudit.classMismatch));
  console.log(`  - Sonata mismatches (encore vs wg): ${detailAudit.sonataMismatch.length}`);
  if (detailAudit.sonataMismatch.length) console.log('   ', JSON.stringify(detailAudit.sonataMismatch));
  console.log(`  - Element mismatches (wg vs enc):   ${detailAudit.wgVsEncoreMismatch.length}`);
  if (detailAudit.wgVsEncoreMismatch.length) console.log('   ', JSON.stringify(detailAudit.wgVsEncoreMismatch));
  console.log(`  - Multi-element Echo abilities:     ${detailAudit.multiElement.length}`);
  if (detailAudit.multiElement.length) console.log('   ', JSON.stringify(detailAudit.multiElement));
  console.log(`  - No-damage-text fallback Echoes:   ${detailAudit.noDamageElement.length}`);
  if (detailAudit.noDamageElement.length) console.log('   ', JSON.stringify(detailAudit.noDamageElement));
  console.log(`Nightmare variants in output:         ${finalEchoes.filter((e) => e.isNightmare).length}`);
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
