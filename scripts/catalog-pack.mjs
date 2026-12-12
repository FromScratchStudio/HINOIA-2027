#!/usr/bin/env node
// Écrit les jumeaux `.js` des catalogues de collection et des projets turbomédia.
//
//   npm run catalog:pack            (lancé aussi avant chaque `npm run build`)
//
// Pour chaque `public/catalogs/<collection>/collection-catalog.json`, et chaque `sequence.json` qu'il référence
// (ou présent sous `projects/`), un fichier jumeau du même nom en `.js` est écrit à côté s'il manque ou s'il est
// plus ancien : `window.__HINOIA_DATA__ = <le JSON>;`. Le site le lit en HTTP via le `.json` ; le jumeau sert
// aux lectures en `file://` (dossier de collection ouvert tel quel, ou repris dans HINOIA-CATALOG).
// Un `sequence.js` exporté par le studio (même format) est gardé tel quel s'il n'est pas plus ancien.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOGS_DIR, COLLECTION_CATALOG_FILE, SEQUENCE_FILE, sidecarScript } from './catalog-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const catalogsDir = join(publicDir, CATALOGS_DIR);

/** Écrit `<fichier>.js` à côté de `<fichier>.json` s'il manque ou est plus ancien. `true` s'il a été écrit. */
export function writeSidecar(jsonPath) {
  const sidecar = jsonPath.replace(/\.json$/i, '.js');
  if (existsSync(sidecar) && statSync(sidecar).mtimeMs >= statSync(jsonPath).mtimeMs) return false;
  const data = JSON.parse(readFileSync(jsonPath, 'utf8')); // valide aussi le JSON
  writeFileSync(sidecar, sidecarScript(data));
  return true;
}

/** Fichier local d'un chemin de catalogue (`null` pour une URL distante). */
function localFile(path, catalogDir) {
  if (typeof path !== 'string' || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(path)) return null;
  return path.startsWith('/') ? join(publicDir, ...path.split('/').filter(Boolean)) : resolve(catalogDir, path);
}

function main() {
  if (!existsSync(catalogsDir)) {
    console.log(`Aucun dossier ${relative(root, catalogsDir)} : rien à préparer.`);
    return;
  }
  let written = 0;
  let problems = 0;
  const write = (file) => {
    try {
      if (writeSidecar(file)) {
        written++;
        console.log(`  ✓ ${relative(root, file).replace(/\.json$/i, '.js')}`);
      }
    } catch (error) {
      problems++;
      console.warn(`  ⚠ ${relative(root, file)} : JSON illisible (${error.message}).`);
    }
  };

  for (const slug of readdirSync(catalogsDir).sort()) {
    const catalogDir = join(catalogsDir, slug);
    const catalogPath = join(catalogDir, COLLECTION_CATALOG_FILE);
    if (!statSync(catalogDir).isDirectory() || !existsSync(catalogPath)) continue;
    write(catalogPath);

    const files = new Set();
    let catalog;
    try {
      catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
    } catch {
      continue; // déjà signalé
    }
    for (const project of catalog.projects ?? []) {
      const entries = [project, ...(Array.isArray(project?.entries) ? project.entries.filter((e) => e?.kind === 'turbomedia') : [])];
      for (const item of entries) {
        const file = localFile(item?.path ?? item?.src, catalogDir);
        if (!file || !/\.json$/i.test(file)) continue;
        if (existsSync(file)) files.add(file);
        else {
          problems++;
          console.warn(`  ⚠ ${slug} / ${project?.id ?? project?.slug ?? '?'} : ${item.path ?? item.src} introuvable.`);
        }
      }
    }
    const projectsDir = join(catalogDir, 'projects');
    if (existsSync(projectsDir)) {
      for (const id of readdirSync(projectsDir)) {
        const file = join(projectsDir, id, SEQUENCE_FILE);
        if (existsSync(file)) files.add(file);
      }
    }
    for (const file of files) write(file);
  }
  console.log(`Catalogues prêts (${written} jumeau${written > 1 ? 'x' : ''} écrit${written > 1 ? 's' : ''}${problems ? `, ${problems} avertissement${problems > 1 ? 's' : ''}` : ''}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
