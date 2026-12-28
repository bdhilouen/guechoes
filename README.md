# Guechoes

A fan-made Wuthering Waves Echo quiz. Open the page, pick a mode, and play—no login, no backend, everything runs as a static site.

UI copy supports English (default) and Indonesian.

## Modes

All four quiz modes are playable and draw from all **187** Echoes (161 regular + 26 Nightmare variants):

- **Echodle** — Daily attribute-deduction challenge. Guess today's secret Echo using Cost, Class, Element (including dual-element support), Sonata set(s), Region, and Version clues. Deterministic local-date rotation with zero monthly duplicates and a 7-day cross-month cooldown, opt-in Silhouette & Name Clue hints, spoiler-free share grid (EN/ID), daily streak tracking, and local midnight countdown.
- **Multiple choice** — Endless streak over all 187 Echoes with smart distractors, keyboard shortcuts (`1–4`, `Enter`), and local best streak tracking.
- **Guess by image** — Endless streak over all 187 Echoes with typo-tolerant `Fuse.js` autocomplete, keyboard navigation (`↑`/`↓`, `Enter`, `Escape`), and alias support.
- **Guess Sonata set** — Endless streak with accumulated score across Easy mode (all 44 Cost-4 bosses, including Nightmare bosses) and Hard mode (all 187 Echoes).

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
├── public/images/
│   ├── echoes/            # 187 Echo icons (WebP with transparent alpha)
│   └── sonata/            # 37 Sonata set icons (WebP)
├── scripts/
│   └── scrape-echoes.mjs  # Data scraper, metadata applier & WebP downloader
└── src/
    ├── components/        # Shared UI components (EchoArtwork)
    ├── data/              # echoes.json & sonata-sets.json
    ├── i18n/              # EN / ID UI dictionaries
    ├── lib/               # Data indexes, quiz logic, daily seeder, preload, storage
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
- [wuthering.gg](https://wuthering.gg/echos) for playable Echo reconciliation, Echo Ability damage attributes (elements), and live Sonata sets

Currently stored: **187** Echoes (161 regular + 26 Nightmare variants marked with `isNightmare: true`, full `region` and debut `version` metadata, and `elements[]` supporting dual-element Echoes such as `Nightmare: Kelpie` with `Glacio / Aero`) and **37** Sonata sets with debut `version`.

## Docs

- [DESIGN.md](DESIGN.md) — UI references, typography, layout, and tone
- [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) — Full product specification and roadmap
- [docs/QUIZ_DESIGN.md](docs/QUIZ_DESIGN.md) — Mechanics and balancing notes for all four modes
- [docs/HANDOFF.md](docs/HANDOFF.md) — Current implementation status, architecture, and maintenance notes

## Disclaimer

Fan-made non-commercial project. Wuthering Waves assets and names belong to Kuro Games.
