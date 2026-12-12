#!/usr/bin/env node
// Publie dans une collection un projet exporté par TurboMédia Studio.
//
//   npm run catalog:add -- <dossier-export> --collection <slug> [options]
//
// <dossier-export> : le dossier `export/` du studio (contient sequence.json et assets/).
// Options :
//   --collection <slug>      collection cible (créée si besoin, et ajoutée à data/site.json)   [requis]
//   --id <id>                identifiant du projet (dossier et URL) ; sinon tiré du titre
//   --title <t>  --subtitle <t>  --year <a>  --description <t>  --overview <t>  --tags "a, b"
//   --format <f>             oneshot · series (chapitres) · video (épisodes) · wall · mixed
//                            (défaut : one-shot pour une séquence, série au-delà)
//   --sequence-label <l>     nom de l'unité de lecture (« Épisode », « Partie »…)
//   --cover <chemin>         couverture imposée (relative au catalogue de la collection, ou URL)
//   --collection-title <t>  --collection-description <t>   (à la création de la collection)
//   --update-player          remplace public/vendor/turbomedia-player.js par le lecteur de l'export

import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  buildProjectEntry,
  CATALOGS_DIR,
  COLLECTION_CATALOG_FILE,
  emptyCollectionCatalog,
  EXPORT_EXCLUDED,
  FORMATS,
  isValidId,
  PLAYER_FILE,
  SEQUENCE_FILE,
  slugify,
  upsertProject,
  withCollection,
} from './catalog-lib.mjs';
import { writeSidecar } from './catalog-pack.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sitePath = join(root, 'data', 'site.json');

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    collection: { type: 'string' },
    id: { type: 'string' },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    year: { type: 'string' },
    description: { type: 'string' },
    overview: { type: 'string' },
    tags: { type: 'string' },
    format: { type: 'string' },
    'sequence-label': { type: 'string' },
    cover: { type: 'string' },
    'collection-title': { type: 'string' },
    'collection-description': { type: 'string' },
    'update-player': { type: 'boolean', default: false },
  },
});

function fail(message) {
  console.error(`Erreur : ${message}`);
  process.exit(1);
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

// 0. Arguments.
const source = positionals[0] ? resolve(positionals[0]) : null;
if (!source) fail('indiquez le dossier d’export du studio.\n  Usage : npm run catalog:add -- <dossier-export> --collection <slug> [--id mon-projet] [--title …]');
const sequenceFile = join(source, SEQUENCE_FILE);
if (!existsSync(sequenceFile)) fail(`« ${SEQUENCE_FILE} » introuvable dans ${source} (est-ce bien le dossier d’export du studio ?).`);
const collection = opts.collection;
if (!isValidId(collection)) fail('--collection <slug> est requis (lettres minuscules, chiffres et tirets).');
if (opts.format && !FORMATS.includes(opts.format)) fail(`--format : « ${opts.format} » inconnu (${FORMATS.join(', ')}).`);

const project = readJson(sequenceFile);
if (!Array.isArray(project.sequences)) fail(`${SEQUENCE_FILE} n’est pas un projet turbomédia (aucune séquence).`);
const id = opts.id ?? slugify(opts.title ?? project.title ?? basename(dirname(source)));
if (!isValidId(id)) fail(`identifiant « ${id} » invalide (lettres minuscules, chiffres et tirets) — précisez --id.`);

// 1. La collection : son dossier et son catalogue (créés au besoin), sa place dans data/site.json.
const catalogDir = join(root, 'public', CATALOGS_DIR, collection);
const catalogPath = join(catalogDir, COLLECTION_CATALOG_FILE);
mkdirSync(catalogDir, { recursive: true });
const created = !existsSync(catalogPath);
const catalog = created
  ? emptyCollectionCatalog(collection, { title: opts['collection-title'], description: opts['collection-description'] })
  : readJson(catalogPath);
const site = readJson(sitePath);
const publishedSite = withCollection(site, collection);
if (publishedSite !== site) writeJson(sitePath, publishedSite);

// 2. Les fichiers du projet : sequence.json, sequence.js, assets/, polices… (la page de démo et le lecteur restent hors du dossier).
const target = join(catalogDir, 'projects', id);
rmSync(target, { recursive: true, force: true }); // republier = remplacer proprement (pas d'assets orphelins)
mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true, filter: (path) => !(dirname(path) === source && EXPORT_EXCLUDED.has(basename(path))) });

// 3. Le lecteur partagé : gardé tel quel, sauf demande explicite (un export plus ancien a un lecteur plus ancien).
if (opts['update-player']) {
  const exportedPlayer = join(source, PLAYER_FILE);
  if (!existsSync(exportedPlayer)) fail(`--update-player : aucun ${PLAYER_FILE} dans l’export.`);
  mkdirSync(join(root, 'public', 'vendor'), { recursive: true });
  copyFileSync(exportedPlayer, join(root, 'public', 'vendor', PLAYER_FILE));
  console.log(`Lecteur mis à jour : public/vendor/${PLAYER_FILE}`);
}

// 4. L'entrée du catalogue, puis les jumeaux .js.
const existing = (catalog.projects ?? []).find((p) => (p.id ?? p.slug) === id || p.slug === id);
const entry = buildProjectEntry(
  project,
  id,
  {
    title: opts.title,
    subtitle: opts.subtitle,
    year: opts.year,
    description: opts.description,
    overview: opts.overview,
    tags: opts.tags ? opts.tags.split(',').map((t) => t.trim()).filter(Boolean) : undefined,
    format: opts.format,
    sequenceLabel: opts['sequence-label'],
    cover: opts.cover,
  },
  existing,
);
writeJson(catalogPath, upsertProject(catalog, entry));
writeSidecar(catalogPath);
writeSidecar(join(target, SEQUENCE_FILE));

const count = project.sequences.length;
console.log(`${created ? `Collection « ${collection} » créée. ` : ''}${existing ? 'Projet mis à jour' : 'Projet ajouté'} : « ${entry.title} » → ${relative(root, target)}`);
console.log(`  ${count} séquence${count > 1 ? 's' : ''} → /collections/${collection}/${existing?.slug ?? id}/`);
if (!entry.cover && !entry.thumbnail) console.log('  Aucune couverture : ajoutez une image au projet dans le studio, ou passez --cover <chemin>.');
