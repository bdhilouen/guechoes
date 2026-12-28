# Guechoes

A fan-made Wuthering Waves Echo quiz. Open the page, pick a mode, and play—no login, no backend, everything runs as a static site.

UI copy supports English (default) and Indonesian.

## Modes

All four quiz modes are playable and draw from all **187** Echoes (161 regular + 26 Nightmare variants):

- **Echodle** — Daily Echo deduction challenge. Guess today's secret Echo using Cost, Class, Attribute, Sonata sets, Region, and Version clues. Deterministic local-date rotation with zero monthly duplicates and a 7-day cross-month cooldown, opt-in Silhouette & Name Clue hints, spoiler-free share grid (EN/ID), daily streak tracking, and local midnight countdown.
- **Multiple choice** — Endless streak over all 187 Echoes with smart distractors, keyboard shortcuts (`1–4`, `Enter`), and local best streak tracking.
- **Guess by image** — Endless streak over all 187 Echoes with typo-tolerant `Fuse.js` autocomplete, keyboard navigation (`↑`/`↓`, `Enter`, `Escape`), and alias support.
- **Guess Sonata set** — Endless streak with accumulated score across Easy mode (all 44 Cost-4 bosses) and Hard mode (all 187 Echoes).

## Encyclopedia

A built-in reference archive for all **187** Echoes and **37** Sonata sets:

- **Echoes list (`/encyclopedia`)** — Fuzzy search (`Fuse.js`), collapsible filters (`Cost`, `Class`, `Attribute`, `Region`, `Sonata set`, `Version`, `Type`, `Sort`), and compact cards showing name, `Cost · Class`, and Sonata icons.
- **Echo detail (`/encyclopedia/:id`)** — Full artwork, complete attributes (`Cost`, `Class`, `Attribute`, `Region`, `Version`), clickable Sonata sets (`1-pc`/`3-pc`/`5-pc`, debut version, Echo count), bidirectional base/Nightmare variant links, and `Previous` / `Next` navigation.
- **Sonata sets (`/encyclopedia/sonata`)** — Browse and search all 37 sets with Echo counts; clicking any set filters the Echoes list via `/encyclopedia?sonata=<id>`.

## Routes

History API routing (no router library) with `wrangler.jsonc` (`single-page-application`) for Cloudflare SPA fallback:

| Path | View |
| --- | --- |
| `/` | Home |
| `/echodle` | Echodle (daily) |
| `/multiple-choice` | Multiple choice |
| `/guess-by-image` | Guess by image |
| `/guess-sonata` | Guess Sonata set |
| `/encyclopedia` | Echo encyclopedia (`?sonata=<id>` filter supported) |
| `/encyclopedia/sonata` | Sonata sets index |
| `/encyclopedia/:echoId` | Echo detail page |

## Stack

- **Frontend:** React 19, TypeScript, Vite
- **Styling:** Tailwind CSS v4 with CSS variables from `DESIGN.md`
- **Fonts:** Barlow & Barlow Condensed (`@fontsource`, self-hosted)
- **Search:** Fuse.js
- **Data & state:** Static JSON + `localStorage`

## Project Structure

```text
guechoes/
├── DESIGN.md              # Visual references, layout rules, and copy guide
├── docs/                  # Product spec, quiz design notes, and handoff doc
├── public/
│   ├── favicon.svg        # Site favicon
│   └── images/
│       ├── echoes/        # 187 Echo icons (WebP with transparent alpha)
│       └── sonata/        # 37 Sonata set icons (WebP)
├── scripts/
│   └── scrape-echoes.mjs  # Data scraper, metadata applier & WebP downloader
└── src/
    ├── components/        # EchoArtwork & EchoEncyclopedia
    ├── data/              # echoes.json & sonata-sets.json
    ├── i18n/              # EN / ID UI dictionaries
    ├── lib/               # Data indexes, router, quiz logic, daily seeder, preload, storage
    ├── modes/             # Quiz mode components (lazy-loaded)
    └── types/             # Shared TypeScript types
```

## Getting Started

Requires Node.js and `pnpm` (or `npm`).

```bash
pnpm install
pnpm dev
```

## Commands

| Command | Description |
| --- | --- |
| `pnpm dev` | Start local dev server |
| `pnpm typecheck` | Run TypeScript check |
| `pnpm build` | Typecheck and build static output to `dist/` |
| `pnpm preview` | Preview the production build locally |
| `pnpm scrape` | Refresh Echo/Sonata JSON and WebP icons |

## Data

Dataset is generated once via `scripts/scrape-echoes.mjs` by reconciling:

- [encore.moe](https://encore.moe/) API for Echo catalog, Sonata groups, and WebP icons
- [wuthering.gg](https://wuthering.gg/echos) for playable Echo reconciliation, Echo Ability damage Attributes, and live Sonata sets

Currently stored: **187** Echoes (161 regular + 26 Nightmare variants marked with `isNightmare: true`, full `region` and debut `version` metadata, and `attributes[]` supporting dual-attribute Echoes such as `Nightmare: Kelpie` with `Glacio / Aero`) and **37** Sonata sets with debut `version`.

## Docs

- [DESIGN.md](DESIGN.md) — UI references, typography, layout, and tone
- [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) — Full product specification and roadmap
- [docs/QUIZ_DESIGN.md](docs/QUIZ_DESIGN.md) — Mechanics and balancing notes for all four modes

## Disclaimer

Fan-made non-commercial project. Wuthering Waves assets and names belong to Kuro Games.
