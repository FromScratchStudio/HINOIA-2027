# HINOIA — Creative Studio

A minimalistic, modern web presence for **HINOIA**, a creative studio for comics and transmedia storytelling.

## Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, Static Site Generation) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| State / Persistence | [Zustand](https://github.com/pmndrs/zustand) + `localStorage` |
| Data | JSON files in `/data` |
| Testing | [Vitest](https://vitest.dev) + Testing Library |

## Project structure

```
src/
  app/                   # Next.js App Router pages
    page.tsx             # Home — hero + showcase carousel
    collections/
      page.tsx           # Collections grid
      [slug]/
        page.tsx         # Collection detail grid
        [projectSlug]/
          page.tsx       # Project detail (overview, drafts, chapters)
  components/ui/         # Reusable UI components
    Nav.tsx
    ShowcaseCarousel.tsx
    GridCard.tsx
  lib/
    data.ts              # build-time loader (site.json + collection catalogs)
    catalog.ts           # collection catalog → site model (turbomedia sequences → chapters/episodes)
    turbomedia.ts        # browser side: shared player loading, sequence extraction
  store/
    viewer.ts            # Zustand store (persisted to localStorage)
  types/
    index.ts             # Shared TypeScript interfaces
  __tests__/             # Vitest unit tests

data/
  site.json              # Seed data: showcase items + collections/projects

public/assets/           # Local media assets (images, gifs, videos)
```

## Data model

No database, no CMS. Content is read at build time:

```
data/site.json                                  showcase + ordered list of published collection slugs
public/catalogs/<collection>/
  collection-catalog.json                       the collection and its projects (edit this)
  collection-catalog.js                         generated twin (window.__HINOIA_DATA__ = …)
  projects/<project>/                           a TurboMédia Studio export, as is
    sequence.json · sequence.js · assets/…
public/vendor/turbomedia-player.js              shared TurboMédia player
```

```
Collection (collection-catalog.json)
└── projects[]          Project — `path` → sequence.json of a TurboMédia export
    ├── sequences       → chapters (series) / episodes (video) / one reading (oneshot)
    └── entries[]       extra leaves: html | text | image | audio | pdf | chapter | link | video | turbomedia
```

**Turbomedia is the default format** for one-shots, chapters and episodes: chapters and episodes are not listed by
hand, they are the sequences of the project's turbomedia. See [docs/turbomedia.md](docs/turbomedia.md).

## Getting started

```bash
npm install
npm run dev        # development server at http://localhost:3000
npm run build      # production build
npm test           # run unit tests
npm run lint       # ESLint
npm run catalog:add -- <export> --collection <slug>   # publish a TurboMédia Studio export
npm run catalog:pack                                  # regenerate the .js twins of catalogs
```

## Adding content

Publish a TurboMédia Studio export (the project's `export/` folder) into a collection:

```bash
npm run catalog:add -- <export-folder> --collection norush --id itinerance --format series
```

It copies the export to `public/catalogs/norush/projects/itinerance/`, adds or updates the project in
`collection-catalog.json` (hand-written fields are kept on republish) and publishes the collection in
`data/site.json` if needed. `npm run catalog:pack` (also run before every build) refreshes the `.js` twins.

### Example: `assets/exemple-turbomedia`

The ASSETS collection ships the TurboMédia Studio demo export from
[HINOIA-CATALOG](https://github.com/FromScratchStudio/HINOIA-CATALOG) as a working reference. It was published with:

```bash
npm run catalog:add -- ../HINOIA-CATALOG/projects/exemple --collection assets --id exemple-turbomedia \
  --title "Projet d’exemple" --subtitle "Démonstration turbomédia" --year 2026 \
  --tags "Démo,Turbomédia,Texte animé" --format series
```

which produced:

```
public/catalogs/assets/
  collection-catalog.json / .js          ← project entry added (hand-written fields kept)
  projects/exemple-turbomedia/
    sequence.json / sequence.js           ← the export, with its .js twin
    assets/logo.svg                       ← also used as the project cover
```

```json
{
  "id": "exemple-turbomedia",
  "title": "Projet d’exemple",
  "format": "series",
  "cover": "projects/exemple-turbomedia/assets/logo.svg",
  "path": "projects/exemple-turbomedia/sequence.json"
}
```

The export holds two sequences (« Titre », « Logo »), so the site builds two chapters, each playing only its own
sequence:

| Page | URL |
| --- | --- |
| Project (chapter list) | `/collections/assets/exemple-turbomedia/` |
| Chapitre 01 — Titre | `/collections/assets/exemple-turbomedia/titre/` |
| Chapitre 02 — Logo | `/collections/assets/exemple-turbomedia/logo/` |

With `"format": "oneshot"` the same export would instead play in full on the project page, with its sequences as a
table of contents. `src/__tests__/data.test.ts` checks this example; remove the project from the catalog (and its
folder) together with that test if you no longer want it.

Other assets (thumbnails, images, PDFs…) go under `public/`, referenced by `/…` URLs or by paths relative to the
collection catalog. Full guide: [docs/turbomedia.md](docs/turbomedia.md).

## Local persistence

The viewer's navigation history (visited collections & projects) is persisted in `localStorage` under the key `hinoia-viewer-state` via Zustand's `persist` middleware.

## Deployment path configuration

The app supports root deployments (e.g. `https://example.com/`) and subpath deployments (e.g. GitHub Pages project sites).

- The default build targets the domain root (`/`).
- If you deploy under a subpath, set `NEXT_PUBLIC_BASE_PATH` at build time.
- Leave `NEXT_PUBLIC_BASE_PATH` unset for root-domain deployments.
- This repository's GitHub Actions publication to `HINOIA/Studio` sets `NEXT_PUBLIC_BASE_PATH=/Studio`.

See `docs/deployment/github-pages-hinoia.md` for the source-to-publication workflow with cross-organization GitHub Actions deployment.
