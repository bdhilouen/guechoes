# Quiz & Data Design — Guechoes

> **Scope:** Design blueprint for all 4 Guechoes quiz modes, grounded in *Wuthering Waves* Echo mechanics (1.0 through 2.x+), plus concrete recommendations for `src/data/echoes.json`, `src/data/sonata-sets.json`, TypeScript helpers, lazy loading, and image preloading.  
> **Companion Doc:** [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) · **Core Types:** [echo.ts](../src/types/echo.ts)  
> **Status:** Draft v1.0 (pre-data-scrape; exact counts to be verified once `scripts/` populates `src/data/*.json`)

---

## 1. Wuthering Waves Echo Domain Analysis

Before tuning quiz mechanics, a few real *Wuthering Waves* rules directly shape fairness and edge cases across all four modes:

### 1.1 Cost ↔ Class Coupling
| Cost | Class | Source | Typical Main Stat Focus |
|---|---|---|---|
| `1` | `Common` | Minor overworld Tacet Discords | HP%, ATK%, DEF% |
| `3` | `Elite` | Tougher overworld elites / mini-bosses | Attribute DMG%, ER%, ATK%/HP%/DEF% |
| `4` | `Overlord` | Major open-world & weekly bosses | Crit. Rate%, Crit. DMG%, ATK%/HP%/DEF% |
| `4` | `Calamity` | Story / world-threat bosses (e.g., *Bell-Borne Geochelone*, *Dreamless*) | Crit. Rate%, Crit. DMG%, Healing/ATK%/HP%/DEF% |

**Design implication:** `cost` and `class` are almost strictly redundant (`1 → Common`, `3 → Elite`, `4 → Overlord | Calamity`). They only diverge for `4`-cost bosses. Keep both columns in Wordle for visual clarity and *Loldle* familiarity, but do **not** rely on them as two independent narrowing axes when evaluating difficulty.

### 1.2 Element / Damage Attribute (`EchoElement`)
In *Wuthering Waves*, an Echo's `element` is the **damage attribute dealt by its active Echo Skill**, which is independent of the Sonata Sets it can drop with:
- Standard elemental attributes: `Glacio`, `Fusion`, `Electro`, `Aero`, `Spectro`, `Havoc`.
- `Physical`: Used by several utility/common/elite Echoes (e.g., *Spearback*, *Stonewall Bracer*, *Dwarf Cassowary*, *Diamondclaw*, *Vanguard Junrock*, *Diggy Duggy*) and special/collab Echoes (e.g., *Nightmare: Adam Smasher*). There is no dedicated Physical Sonata Set, which makes `Physical` an informative, rare clue in Wordle and an interesting distractor trap.

**Normalization rule for scraping:** If a source leaves an Echo's damage attribute blank or labels it `"Non-elemental"` / `"Kinetic"`, map it explicitly to `Physical` rather than inventing a new union member.

### 1.3 Sonata Sets (1.x Core, 2.x Expansions, & Multi-Sonata Echoes)
Wuthering Waves has expanded from 9 launch sets to both **5-piece** and **3-piece** Sonata families:

- **1.0 Core (9 × 5-pc):** *Freezing Frost*, *Molten Rift*, *Void Thunder*, *Sierra Gale*, *Celestial Light*, *Havoc Eclipse* (also displayed as *Sun-sinking Eclipse* on some community databases — normalize display name to official in-game localization), *Rejuvenating Glow*, *Moonlit Clouds*, *Lingering Tunes*.
- **2.0 Rinascita (5 × 5-pc):** *Frosty Resolve*, *Eternal Radiance*, *Midnight Veil*, *Empyrean Anthem*, *Tidebreaking Courage*.
- **2.2–2.4+ Expansions (5-pc & 3-pc):** *Gusts of Welkin* (5-pc), *Windward Pilgrimage* (5-pc), *Flaming Clawprint* (5-pc), *Crown of Valor* (3-pc), *Law of Harmony* (3-pc), *Flamewing's Shadow* (3-pc), *Dream of the Lost*, *Thread of Severed Fate* (2.8+), and any newer sets pulled by the scraper.

**Multi-Sonata reality:**
- Most **Common (1-cost)** and **Elite (3-cost)** Echoes belong to **2–3 Sonata Sets** (e.g., *Autopuppet Scout*: *Freezing Frost* / *Celestial Light*; *Chasm Guardian*: *Lingering Tunes* / *Rejuvenating Glow*).
- Most **Overlord / Calamity (4-cost)** Echoes belong to **1–2 Sonata Sets** (e.g., *Bell-Borne Geochelone*: *Rejuvenating Glow* / *Moonlit Clouds*).
- Future/edge Echoes may belong to **>3 Sonata Sets**. Mode 4's selection cap must be computed dynamically from the target Echo rather than hardcoded to `3` (see [Section 5](#5-mode-4-sonata-set-quiz-easy--hard--endless-streak)).

### 1.4 Special Variants: Nightmare vs. Phantom Echoes
| Variant Type | Gameplay Status | Guechoes Recommendation |
|---|---|---|
| **Nightmare Echoes** (e.g., *Nightmare: Crownless*, *Nightmare: Feilian Beringal*, *Nightmare: Inferno Rider*, *Nightmare: Mourning Aix*, *Nightmare: Thundering Mephis*, *Nightmare: Tempest Mephis*, *Nightmare: Impermanence Heron*, plus 1/3-cost variants) | Separate Echo entries with distinct active/passive skills, version (`2.x`), and sometimes **different Sonata Sets** from their base 1.0 counterpart. | **Include** as distinct entries in all modes. Mark with optional `isNightmare: true` / `variantOf: "<base-id>"` metadata so distractors and search ranking stay fair. |
| **Phantom Echoes** (cosmetic skins) | Identical Cost, Class, Element, Sonata Sets, and Region to the base Echo; only the icon/model palette differs. | **Exclude** from the core quiz dataset (they duplicate every attribute and would create unwinnable Wordle ambiguities). |

### 1.5 Regions & Patch Versions
- **Huanglong:** `1.0` (Jinzhou, Central Plains, Tiger's Maw, Wuming Bay), `1.1` (Mt. Firmament).
- **The Black Shores:** `1.3` (*To the Shore's End*).
- **Rinascita:** `2.0` (Ragunna), `2.2` (Avinoleum), `2.4` (Septimont), and subsequent 2.x sub-regions.

**Important:** Always compare patch versions numerically as `[major, minor]` tuples (e.g., `2.10 > 2.2`). Never use lexicographical string comparison.

---

## 2. Mode 1: Daily Echo Wordle (Loldle-Style)

### 2.1 Attribute Columns & Discrimination Value
| Column | Values / Cardinality | Comparison Type | Discrimination Power | Notes |
|---|---|---|---|---|
| **Echo** | Unique thumbnail + name | Identity | N/A | Shows player's guessed Echo; clicking/hovering can show localized name. |
| **Cost** | `1`, `3`, `4` (3 values) | Numeric (`✓`, `↑`, `↓`) | Low–Medium | Arrows tell player whether target Cost is higher/lower than the guess. |
| **Class** | `Common`, `Elite`, `Overlord`, `Calamity` (4 values) | Exact (`✓`, `✗`) | Low–Medium | Only adds info beyond Cost when Cost is `4` (`Overlord` vs `Calamity`). |
| **Element** | 7 values (`Glacio`, `Fusion`, `Electro`, `Aero`, `Spectro`, `Havoc`, `Physical`) | Exact (`✓`, `✗`) | High | Fast, crisp partition of the pool. |
| **Sonata Set(s)** | Set of 1–3+ IDs from ~15–22+ sets | Set Match (`✓`, `~`, `✗`) | Very High | Best single discriminator in the game. Render tiny Sonata icons alongside tooltips/names. |
| **Region** *(optional badge or sub-label)* | `Huanglong`, `Black Shores`, `Rinascita`, etc. | Exact (`✓`, `✗`) | Medium | Can be paired in the same cell as Patch Version to keep mobile table width compact (`Huanglong · 1.0`). |
| **Version** | `1.0`, `1.1`, `1.3`, `2.0`, `2.2`, `2.4`, ... | Numeric (`✓`, `↑`, `↓`) | High | Strongly separates 1.x Huanglong from 2.x Rinascita and Nightmare variants. |

**Mobile layout tip:** Use **5 comparison columns + Echo thumbnail** on small screens by combining **Region** and **Version** into one cell (with independent status indicators or prioritizing Version color/arrow + Region subtitle), or use a horizontally scrollable compact table with a sticky Echo thumbnail column.

### 2.2 Exact Comparison Rules
Let `guess` and `target` be `EchoItem` objects:

1. **Cost (`cost`):**
   - `guess.cost === target.cost` → `correct` (`✓` green)
   - `guess.cost < target.cost` → `higher` (`↑` red/amber — target is higher)
   - `guess.cost > target.cost` → `lower` (`↓` red/amber — target is lower)
2. **Class (`class`):**
   - Exact equality → `correct` (`✓` green), else `wrong` (`✗` red).
3. **Element (`element`):**
   - Exact equality → `correct` (`✓` green), else `wrong` (`✗` red).
4. **Sonata Sets (`sonataSets`):**
   - Treat both arrays as **unordered sets** (deduplicated).
   - `sameSize && every g in guess is in target` → `correct` (`✓` green).
   - `intersection.size > 0` (at least one shared set, but not exact) → `partial` (`~` yellow).
   - `intersection.size === 0` → `wrong` (`✗` red).
   - *UI detail:* Show the guessed Echo's Sonata icons; optionally highlight the **individual** icon border inside the cell? **No** — standard *Loldle* keeps the cell-level feedback (`✓`/`~`/`✗`) so players still have to deduce *which* set matched! (This keeps Wordle meaningfully challenging.)
5. **Version (`version`):**
   - Compare via `compareVersions(guess.version, target.version)`:
     - `0` → `correct` (`✓` green)
     - `< 0` → `higher` (`↑` — target was released in a newer patch)
     - `> 0` → `lower` (`↓` — target was released in an older patch)
6. **Region (`region`):**
   - Exact equality → `correct` (`✓` green), else `wrong` (`✗` red).

### 2.3 Daily Seed, No-Repeat Window & Edge Cases
- **Reset boundary:** Local calendar date `YYYY-MM-DD` (matches the spec's "reset setiap pukul 00:00" without confusing players in WIB/WITA/WIT vs UTC). Display a live countdown to local midnight.
- **Deterministic target selection:**
  - Hash `YYYY-MM-DD` using **FNV-1a 32-bit** combined with a fixed salt (`"guechoes-daily-v1"`).
  - Map into a **seeded Fisher-Yates cycle** of `echoes` sorted canonically by `id` (so adding new Echoes in a patch only shifts future days predictably, or even better: append new Echoes to the pool in version order and only re-seed per cycle epoch).
  - Prevent repeating yesterday's Echo when the dataset changes.
- **Duplicate guesses:** Disable already-guessed Echoes in the autocomplete dropdown (or show a subtle `"Guessed"` badge and ignore submit).
- **Nightmare variant edge case:** If the target is `Nightmare: Crownless`, guessing `Crownless` gives `Cost ✓`, `Class ✓`, `Element ✓`, `Sonata ✓` (if identical), and **`Version ↑` + `Region ✗`** — a super satisfying "Aha!" moment rather than a frustrating tie!
- **Win / Give Up / Share:**
  - No hard guess limit (classic *Loldle* feel — players can keep deducing until solved or hit **Give Up** after e.g. 5 guesses).
  - **Spoiler-free Share Grid** (`EN`/`ID` header + attempt count + emoji rows):
    ```text
    Guechoes Daily #42 — 4/∞
    🟩🟥🟥🟨⬆️
    🟩🟩🟩🟨⬆️
    🟩🟩🟩🟩⬆️
    🟩🟩🟩🟩🟩
    https://guechoes.pages.dev
    ```
    Use `🟩` (`correct`), `🟨` (`partial`), `🟥` (`wrong`), `⬆️` (`higher`), `⬇️` (`lower`).

---

## 3. Mode 2: Multiple Choice (Endless Streak)

### 3.1 Smart Distractor Selection Algorithm
Random distractors make a 4-option image quiz too easy (e.g., showing a tiny *Glacio* Puff next to *Dreamless*). Use a **tiered similarity scorer** to pick 3 plausible distractors for `target`:

```ts
function distractorScore(candidate: EchoItem, target: EchoItem): number {
  let score = 0;
  if (candidate.class === target.class) score += 4;
  if (candidate.cost === target.cost) score += 3;
  if (candidate.element === target.element) score += 2;
  if (candidate.region === target.region) score += 1;
  // Shared at least one Sonata Set adds extra plausibility
  if (candidate.sonataSets.some((s) => target.sonataSets.includes(s))) score += 2;
  return score;
}
```

**Streak-scaled difficulty curve:**
| Current Streak | Distractor Pool Band | Why |
|---|---|---|
| `0 – 4` (Warm-up) | Moderate similarity (`score` between 3 and 7, avoiding exact same `variantOf` family) | Lets new players build momentum quickly. |
| `5 – 14` (Standard) | High similarity (top-scoring candidates matching same `class` or `cost`, fallback to next tier if <3) | Matches the spec's smart-distractor goal. |
| `15+` (Master) | Tightest similarity (same `class` + `element` / `sonataSet`, **including** Nightmare vs base counterpart when visually distinct) | Creates exciting high-streak tension. |

### 3.2 Anti-Frustration Rules
- **Shuffle bag (no repeats):** Build a Fisher-Yates shuffled queue of all Echo IDs. Only reshuffle when exhausted, and ensure the first Echo of the new bag is **not** identical to the last Echo of the previous bag.
- **Image ambiguity guard:** Before allowing `Nightmare: X` and base `X` as simultaneous choices below streak 15, check `variantOf` (`(a.variantOf ?? a.id) === (b.variantOf ?? b.id)`). Exclude sibling variants on early streaks so mobile thumbnails never feel unfair.
- **Option order:** Shuffle the 4 buttons independently on every round so the correct answer is uniformly distributed across positions A/B/C/D.
- **Visual feedback & auto-advance:**
  - On **correct**: highlight green with `✓` for ~650 ms, then advance immediately (using the preloaded next image).
  - On **wrong**: highlight the wrong choice red (`✗`), highlight the correct choice green (`✓`), pause on the result card with Echo details (Cost/Class/Element/Region), Streak, and Best Streak, plus a single-tap **Play Again** button.
- **Accessibility:** Keyboard shortcuts `1`–`4` select options on desktop; `alt="Mystery Echo"` while unanswered.

---

## 4. Mode 3: Autocomplete by Image (Endless Streak)

### 4.1 Normalization Pipeline
Before indexing (or comparing exact matches), normalize strings with a pure helper:

```ts
export function normalizeQuery(input: string): string {
  return input
    .normalize('NFD')                   // Split diacritics: "é" -> "e" + "\u0301"
    .replace(/[\u0300-\u036f]/g, '')    // Strip combining marks ("Jué" -> "Jue")
    .toLowerCase()
    .replace(/['’`]/g, '')              // "Flamewing's" -> "flamewings"
    .replace(/[:\-_/]+/g, ' ')          // "Nightmare: Crownless" -> "nightmare crownless"
    .replace(/[^a-z0-9\s]/g, '')        // Remove remaining punctuation
    .replace(/\s+/g, ' ')
    .trim();
}
```

This ensures:
- `jue` and `jué` both match **Jué**.
- `bell borne` and `bellborne` match **Bell-Borne Geochelone**.
- `nm crownless` (via alias) and `nightmare crownless` match **Nightmare: Crownless**.
- `flamewings shadow` matches **Flamewing's Shadow** (if used in Sonata search or Echoes with apostrophes).

### 4.2 Fuse.js v7.1 Configuration
Verified against the installed `fuse.js` (`^7.1.0`) type definitions (`IFuseOptions<T>`), which natively includes `ignoreDiacritics`:

```ts
import Fuse, { type IFuseOptions } from 'fuse.js';

export interface SearchableEcho {
  id: string;
  echo: EchoItem;
  nameEn: string;
  nameId: string;
  aliases: string[]; // normalized aliases & shorthands
}

export function createEchoFuseOptions(locale: Locale): IFuseOptions<SearchableEcho> {
  return {
    isCaseSensitive: false,
    ignoreDiacritics: true,
    ignoreLocation: true,        // Match "Crownless" inside "Nightmare: Crownless" equally well
    threshold: 0.35,             // Balanced typo tolerance without flooding irrelevant hits
    minMatchCharLength: 2,
    includeScore: true,
    shouldSort: true,
    keys: [
      { name: locale === 'id' ? 'nameId' : 'nameEn', weight: 1.0 },
      { name: locale === 'id' ? 'nameEn' : 'nameId', weight: 0.8 },
      { name: 'aliases', weight: 0.6 },
    ],
  };
}
```

**Why these weights & options work well:**
- Players switching UI to `ID` often still type well-known English Echo names (e.g., `Crownless`, `Inferno Rider`), so keeping the secondary locale weighted at `0.8` prevents missed matches.
- `threshold: 0.35` forgives 1–2 character typos (e.g., `croenless`, `beringel`, `geochelo`) while capping noisy results on short names like `Jué` or `Gulpuff`.
- Always slice displayed suggestions to **max 6 items** (`limit: 6` in `fuse.search(query, { limit: 6 })`).

### 4.3 Aliases & Edge Cases
Recommended curated aliases (stored in optional `aliases?: string[]` on `EchoItem`, populated by scraper or a small manual override map in `scripts/aliases.json`):
- `jue`: `["jue"]` (plus automatic diacritic stripping handles `Jué` automatically)
- `bell-borne-geochelone`: `["turtle", "bell borne", "geochelone"]`
- `nightmare-*`: auto-generate `"nm <base name>"` alias at index build time!
- Hyphenated names (e.g., `Cyan-Feathered Heron`): auto-generate space-separated and stripped forms via `normalizeQuery`.

### 4.4 Keyboard & Mobile Interaction Rules
- `ArrowDown` / `ArrowUp`: move active suggestion highlight (wrapping around).
- `Enter`:
  - If a suggestion is highlighted → select & submit that Echo.
  - Else if query is non-empty and top match is an exact normalized match (or only 1 suggestion exists) → submit it.
  - Else → do not accidentally end the streak; highlight the first suggestion so the user confirms with a second `Enter` or tap.
- `Escape`: close dropdown.
- **No free giveaways:** Never reveal `cost`/`class`/`sonata` inside the suggestion dropdown in Mode 3 (show only thumbnail? **No!** Definitely do **not** show thumbnails in Mode 3 suggestions — only the localized Echo name, otherwise players match visually instead of recalling the name!).

---

## 5. Mode 4: Sonata Set Quiz (Easy & Hard — Endless Streak)

### 5.1 Difficulty Pools
| Difficulty | Filter | Typical Pool Size | Character |
|---|---|---|---|
| **Easy (Boss)** | `echo.cost === 4` (`Overlord` & `Calamity`) | Smaller (~20–35 Echoes) | Recognizable bosses with 1–2 Sonata Sets; great for learning the icons. |
| **Hard (All Echoes)** | All Echoes (`Common`, `Elite`, `Overlord`, `Calamity`) | Full dataset (100+ Echoes) | Includes 2–3 set overworld Echoes where deep farming knowledge shines. |

### 5.2 Dynamic Selection Cap (`maxSelect`)
Per product spec, players can select up to **3 Sonata Sets** — unless the target Echo itself has more than 3 sets:

```ts
export function getMaxSonataSelection(echo: EchoItem): number {
  return Math.max(3, echo.sonataSets.length);
}
```

- Show a crisp counter above the grid: e.g., `Selected: 2 / 3` (or `2 / 4` if an Echo ever has 4 sets).
- Disable **Submit** until at least 1 set is selected.
- Clicking an already-selected set toggles it off; clicking a new set when at capacity shows a subtle shake/toast instead of silently dropping another pick.

### 5.3 Scoring Formula & Continue Rule
Let:
- `T = new Set(target.sonataSets)` (actual sets)
- `S = new Set(selectedIds)` (player picks, `1 <= |S| <= maxSelect`)
- `hits = |S ∩ T|` (correctly picked)
- `wrong = |S \ T|` (picked sets the Echo does not have)
- `missed = |T \ S|` (actual sets the player did not pick)
- `isPerfect = wrong === 0 && missed === 0`

**Recommended Formula (Default — Balanced & Un-gameable):**

```ts
export interface SonataEvalResult {
  hits: number;
  wrong: number;
  missed: number;
  isPerfect: boolean;
  roundScore: number;
  continues: boolean;
}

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

  // Score: +1 per correct Sonata Set, plus bonus for Perfect Match
  // Single-set perfect: +1 bonus (total 2); multi-set perfect: +2 bonus
  const perfectBonus = isPerfect ? (target.size > 1 ? 2 : 1) : 0;
  const roundScore = hits + perfectBonus;

  // Continue rule
  const continues =
    mode === 'strict'
      ? isPerfect
      : hits >= 1 && wrong === 0; // Balanced: partial credit allowed if zero wrong picks!

  return { hits, wrong, missed, isPerfect, roundScore, continues };
}
```

**Why `hits >= 1 && wrong === 0` beats blind guessing:**
- If a player guesses 1 set they *know* for sure on a 3-set Echo, they earn `+1` and stay alive — rewarding honest knowledge while clearly displaying the missed sets (`~` yellow badges) so they learn for next time.
- Blindly clicking 3 sets to "spray and pray" fails immediately whenever any picked set is wrong, eliminating gaming of the 3-pick cap.
- Players who sweep all sets without errors earn the **Perfect Bonus** (`+1` for 1-set, `+2` for multi-set), strongly incentivizing full recall.

*(Playtest tuning note: if Hard Mode feels too punishing with `wrong === 0`, we can relax `balanced` mode for `cost !== 4` to `hits >= 1 && hits > wrong`, keeping `strict` as an optional toggle later.)*

### 5.4 Grid UX & Visual Readability
- Render Sonata Sets as a responsive grid of cards: **icon + localized short name + subtle `accentColor` border when selected**.
- Keep grid order **deterministic and stable across rounds** (e.g., sorted by `version` ascending, then `name.en` ascending, or grouped by `1.x` vs `2.x`) so players build muscle memory.
- Minimum touch target `44×44px` on mobile; `aria-pressed="true|false"` on every tile.
- On submission, reveal per-tile feedback with color **and** symbol:
  - Selected & in target → `✓` Green (Correct)
  - Not selected & in target → `~` Amber (Missed)
  - Selected & not in target → `✗` Red (Wrong)

---

## 6. Dataset Shaping, TypeScript Helpers & Performance

### 6.1 Recommended Extensions to `echoes.json` & `sonata-sets.json`
Keep every existing field in [echo.ts](../src/types/echo.ts) **100% required and backward-compatible**. Add optional metadata fields only where they genuinely simplify gameplay logic:

```ts
export interface SonataSet {
  id: string;
  name: LocalizedText;
  icon: string;
  accentColor: string;
  version: string;
  /** Optional: 3-piece vs 5-piece set bonus indicator for future tooltips/grouping */
  pieceBonus?: 3 | 5;
}

export interface EchoItem {
  id: string;
  name: LocalizedText;
  cost: 1 | 3 | 4;
  class: EchoClass;
  element: EchoElement;
  sonataSets: string[];
  region: string;
  version: string;
  image: string;
  /** Optional: search shorthands / alternate names (e.g. ["turtle", "nm crownless"]) */
  aliases?: string[];
  /** Optional: base Echo id for Nightmare/variant entries (e.g. "crownless") */
  variantOf?: string;
  /** Optional: quick flag for Nightmare variants */
  isNightmare?: boolean;
}
```

**Data integrity invariants (enforce in scraper / CI validation script):**
1. Every `echo.sonataSets[i]` must exist in `sonata-sets.json`.
2. Every `echo.id` and `sonata.id` is unique, lowercase kebab-case.
3. No empty `name.en`; `name.id` falls back to `name.en` when missing.
4. `cost` matches `class` (`1 → Common`, `3 → Elite`, `4 → Overlord | Calamity`).
5. `version` matches `/^\d+\.\d+$/`.
6. Every referenced `/images/.../*.webp` file exists on disk.

### 6.2 Indexing & Helper Module Layout
Create focused, zero-dependency pure helper modules under `src/lib/`:

| File | Responsibility |
|---|---|
| `src/lib/echo-data.ts` | Loads JSON once, builds O(1) `Map` indexes (`echoById`, `sonataById`, `echoesByCost`, `echoesByClass`, `echoesByElement`, `echoesBySonata`, `bossEchoes`), exports `getLocalizedName()`, `compareVersions()`, `shuffleBag()`. |
| `src/lib/quiz-wordle.ts` | `getDailyEcho(dateStr, echoes)`, `compareEchoGuess(guess, target)`, `formatShareGrid(rows, meta)`. |
| `src/lib/quiz-mc.ts` | `pickDistractors(target, pool, streak)` with tiered similarity scoring. |
| `src/lib/quiz-search.ts` | `normalizeQuery()`, `createEchoSearchIndex(echoes, locale)` wrapping Fuse.js v7.1 + automatic `nm ` alias generation. |
| `src/lib/quiz-sonata.ts` | `getMaxSonataSelection(echo)`, `evaluateSonataGuess(targetSets, selectedIds, mode)`. |
| `src/lib/image-preload.ts` | `preloadImage(src)` helper using `new Image()` with deduplicated `Set<string>` cache so each URL is fetched at most once. |
| `src/lib/storage.ts` | Extend existing [storage.ts](../src/lib/storage.ts) with versioned keys: `guechoes:daily:v1`, `guechoes:stats:mc:v1`, `guechoes:stats:ac:v1`, `guechoes:stats:sonata:easy:v1`, `guechoes:stats:sonata:hard:v1`. |

### 6.3 Lazy Loading & Bundle Budget (< 150 KB gzipped)
1. **Route/Mode code splitting:** Use `React.lazy()` + `<Suspense>` for each of the 4 mode components (`WordleMode`, `MultipleChoiceMode`, `AutocompleteMode`, `SonataMode`). Only players opening Mode 1 or Mode 3 pay the chunk cost for `fuse.js`!
2. **Deferred Fuse index:** Instantiate `new Fuse(...)` inside `useMemo` on first mount of Mode 1 or Mode 3 (do not build it in `main.tsx`).
3. **Dataset size:** Even at ~150 Echoes + ~20 Sonata Sets, `echoes.json` + `sonata-sets.json` will be roughly ~30–50 KB raw (~8–12 KB gzipped). Importing statically inside a shared data chunk is fast and avoids loading spinners.

### 6.4 Image Preloading Strategy
- **Endless modes (Modes 2, 3, 4):** Preload **only 1 Echo ahead** (`queue[currentIndex + 1].image`) as soon as the current round renders. This matches the spec, keeps bandwidth minimal on mobile data, and makes round transitions feel instant.
- **Sonata icons (Mode 4 & Mode 1):** Sonata icons are tiny (~32–64px WebP) and reused every round; preload them once when entering Mode 4 or Mode 1 with `loading="eager"`.
- **Echo images in active quiz:** Use `width`/`height` attributes (or `aspect-square`) to eliminate Cumulative Layout Shift (CLS), and `alt="Echo to identify"` during active questions so screen readers / broken images never leak the answer.

---

## 7. Quick Implementation & Playtest Checklist
- [ ] Verify scraper maps missing/kinetic damage attributes to `Physical` and excludes cosmetic *Phantom* skins.
- [ ] Confirm `compareVersions('2.10', '2.2') > 0`.
- [ ] Confirm `getMaxSonataSelection` expands cleanly if any Echo has 4+ Sonata Sets.
- [ ] Test Fuse.js with `jue`, `Jué`, `nm crownless`, `bell borne`, and common 1–2 letter typos in both `EN` and `ID`.
- [ ] Playtest Mode 4 Hard Mode for 15–20 rounds to confirm whether `hits >= 1 && wrong === 0` feels fair or if `hits >= 1 && hits > wrong` is more fun.
- [ ] Verify every feedback cell pairs color with a non-color symbol (`✓`, `~`, `✗`, `↑`, `↓`).
