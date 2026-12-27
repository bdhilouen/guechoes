# Guechoes

Lightweight, accessible **Wuthering Waves Echo Quiz** web app built with **Vite + React + TypeScript + Tailwind CSS + Fuse.js**.

See [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) for full product requirements and roadmap.

## Structure

```text
guechoes/
├── docs/                 # Product specification & notes
├── public/images/
│   ├── echoes/           # Echo WebP images
│   └── sonata/           # Sonata Set WebP icons
├── scripts/              # Data scraper & asset optimization scripts
└── src/
    ├── components/       # Shared UI components
    ├── data/             # echoes.json & sonata-sets.json
    ├── i18n/             # EN / ID dictionaries
    ├── lib/              # Helpers (localStorage, search, daily seed)
    ├── modes/            # 4 quiz modes (wordle, multiple-choice, autocomplete, sonata)
    └── types/            # Shared TypeScript interfaces
```

## Development

```bash
pnpm install
pnpm dev
```

## Build & Typecheck

```bash
pnpm typecheck
pnpm build
pnpm preview
```
