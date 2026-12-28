# Guechoes — Engineering Handoff

## Current Status

All four quiz modes in Guechoes are implemented, responsive, bilingual (EN / ID), and fully static (zero backend):

1. **Echodle (Mode 1 — Daily Challenge)** — `src/modes/WordleMode.tsx`, `src/lib/quiz-wordle.ts`
2. **Multiple choice (Mode 2)** — `src/modes/MultipleChoiceMode.tsx`, `src/lib/quiz-mc.ts`
3. **Guess by image (Mode 3)** — `src/modes/AutocompleteMode.tsx`, `src/lib/quiz-search.ts`
4. **Guess Sonata set (Mode 4)** — `src/modes/SonataMode.tsx`, `src/lib/quiz-sonata.ts`

All modes draw from the full **187-Echo** dataset (161 regular + 26 Nightmare variants; Sonata Easy uses all 44 Cost-4 bosses including Nightmare bosses).

---

## Dataset & Schema

- **Files:** `src/data/echoes.json` (187 Echoes) & `src/data/sonata-sets.json` (37 Sonata sets).
- **Assets:** `public/images/echoes/*.webp` (187 files, all with transparent alpha channels) & `public/images/sonata/*.webp` (37 files).
- **Schema (`src/types/echo.ts`):**
  - Every Echo includes `element` (primary element, equals `elements[0]`) and `elements: EchoElement[]` (supports dual-element Echoes such as `Nightmare: Kelpie` with `["Glacio", "Aero"]`).
  - Every Echo includes verified `region` (`Huanglong`, `Black Shores`, `Rinascita`, `Lahai-Roi`, `Mengzhou`) and debut `version` (`1.0` through `3.7`).
  - Every Sonata set includes debut `version` (`1.0` through `3.7`).
- **Helpers (`src/lib/echo-data.ts`):**
  - `getEchoElements(echo)` and `formatEchoElements(echo)` — used across all 4 modes for consistent dual-element display (`Glacio / Aero`).
  - `compareVersions(a, b)` — numeric semantic patch comparison (`-1 | 0 | 1`).
  - `createShuffleBag(pool, avoidFirstId)` — Fisher-Yates shuffle bag preventing back-to-back repeats across bag resets.
- **Scraper (`scripts/scrape-echoes.mjs`):**
  - Preserves element overrides (`Nightmare: Baby Viridblaze Saurian` -> `Fusion`, `Nightmare: Kelpie` -> `["Glacio", "Aero"]`), region metadata, and version metadata on live re-scrapes.
  - Supports `--apply-metadata` for deterministic offline metadata re-application.

---

## Echodle (Mode 1) Architecture

### Deterministic Daily Seeder (`src/lib/quiz-wordle.ts`)
- Pure 32-bit `fnv1a32` + `mulberry32` seeded per calendar month (`guechoes:daily:v1:YYYY-MM`) over the canonically sorted Echo pool (`id` ascending).
- **Zero monthly duplicates:** Each month shuffles the full pool once and indexes day `d` at `deck[d - 1]`.
- **Non-recursive 7-day cross-month cooldown:** `finalMonthDeck` checks indices `0..6` against the last 7 days of the previous month's raw deck (`indices 21..30`) and swaps any collisions with entries at `cursor >= 31`. Because indices `21..30` are never modified by swaps, no recursive lookback is needed (`O(N)` per lookup).
- **Mid-day deploy guard:** Once a player interacts with today's puzzle, `targetId` is anchored in `localStorage` so adding new Echoes mid-day never breaks an active or finished run.

### Comparison Rules (`compareEchoGuess`)
- **Cost:** numeric exact (`✓`), target higher (`↑`), or target lower (`↓`).
- **Class:** exact (`✓`) or wrong (`✗`).
- **Element:** unordered set comparison via `getEchoElements` — exact (`✓`), partial (`~`), or wrong (`✗`).
- **Sonata:** unordered set comparison over `sonataSets` — exact (`✓`), partial (`~`), or wrong (`✗`), supporting up to 4 Sonata sets per Echo.
- **Region:** trimmed case-insensitive exact (`✓`) or wrong (`✗`).
- **Version:** numeric `compareVersions` — exact (`✓`), target higher (`↑`), target lower (`↓`), or `wrong` if malformed.

### UX & Persistence
- **Storage key:** `guechoes:daily:v1` (`DailyStorageV1` in `src/lib/storage.ts`), tracking `currentStreak`, `bestStreak`, `gamesPlayed`, `gamesWon`, `lastCompletedDate`, `lastWonDate`, and active `run`.
- **Progressive hints (opt-in):**
  - Silhouette Hint (unlocks after 4 wrong guesses): CSS cutout (`filter: brightness(0) invert(0.68)`) inside the signature 16px-cut `.echo-image-frame`. Breaks identical-attribute Echo tie groups without extra image assets.
  - Name Clue (unlocks after 7 wrong guesses): initials, word count, and Regular vs Nightmare variant status.
  - Give Up (unlocks after 3 wrong guesses): 2-click inline confirmation (`4s` auto-cancel).
- **Share Grid (`formatShareGrid`):** Chronological `#1 → #N`, spoiler-free emoji rows (`🟩`/`🟨`/`🟥`/`⬆️`/`⬇️`) in EN or ID, appending hint count only when hints were opened.
- **Responsive Layout:** 7-column grid on desktop (`>= 900px`) and stacked 3-row attribute cards on mobile (`< 900px`), with zero horizontal overflow at `360×780`, `1366×650`, and `1920×950`.

---

## Local Storage Keys

| Key | Purpose |
| --- | --- |
| `guechoes:locale` | Saved UI language (`en` \| `id`) |
| `guechoes:daily:v1` | Echodle daily run state, hints, and daily streak stats |
| `guechoes:stats:mc:v1` | Multiple choice best/last streak and games played |
| `guechoes:stats:ac:v1` | Guess by image best/last streak and games played |
| `guechoes:stats:sonata:easy:v1` | Sonata Easy best/last score & streak |
| `guechoes:stats:sonata:hard:v1` | Sonata Hard best/last score & streak |

---

## Validation & Maintenance Commands

```bash
pnpm run typecheck   # TypeScript strict check
pnpm run build       # Typecheck + production bundle into dist/
pnpm run dev         # Local development server
pnpm run scrape      # Refresh Echo/Sonata JSON & WebP icons
```

When adding Echoes from a new Wuthering Waves patch:
1. Update `ECHO_METADATA_GROUPS` / `SONATA_VERSIONS` (and `ELEMENT_OVERRIDES` if any Echo has dual elements or a wiki mismatch) in `scripts/scrape-echoes.mjs`.
2. Run `pnpm run scrape` (or `node scripts/scrape-echoes.mjs --apply-metadata` offline).
3. Verify `pnpm run typecheck` and `pnpm run build` succeed cleanly.
