// Logique pure de la publication des collections (testée dans src/__tests__/catalog-scripts.test.ts).
// Mêmes conventions que HINOIA-CATALOG (scripts/catalog-lib.mjs), étendues aux collections du site.

/** Dossier public des collections, et noms de fichiers. À garder identiques à src/lib/catalog.ts. */
export const CATALOGS_DIR = 'catalogs';
export const COLLECTION_CATALOG_FILE = 'collection-catalog.json';
export const SEQUENCE_FILE = 'sequence.json';
export const PLAYER_FILE = 'turbomedia-player.js';

/** Variable globale des jumeaux `.js` : CONTRAT avec TurboMédia Studio et HINOIA-CATALOG. */
export const SIDECAR_GLOBAL = '__HINOIA_DATA__';

/** Fichiers d'un export du studio à ne pas recopier dans le projet (page de démo, lecteur partagé). */
export const EXPORT_EXCLUDED = new Set(['index.html', PLAYER_FILE]);

export const FORMATS = ['series', 'oneshot', 'wall', 'video', 'mixed'];

/** « Les Ombres d'été » → « les-ombres-d-ete ». */
export function slugify(title) {
  return String(title ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Un identifiant sert de nom de dossier et de segment d'URL. */
export const isValidId = (id) => /^[a-z0-9][a-z0-9-]*$/.test(id ?? '');

/**
 * Contenu d'un jumeau `.js` : une seule affectation de l'objet JSON. `<` et U+2028/U+2029 sont échappés
 * (la valeur est identique, mais le texte ne peut pas fermer une balise `<script>`), comme le fait le studio.
 */
export function sidecarScript(data) {
  const unsafe = new RegExp(`[<${String.fromCharCode(0x2028, 0x2029)}]`, 'g');
  const json = JSON.stringify(data).replace(unsafe, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `window.${SIDECAR_GLOBAL} = ${json};\n`;
}

/**
 * Couverture définie dans le studio (`cover.assetId`), sinon (sauf `explicitOnly`) la première image.
 * Chemin RELATIF AU CATALOGUE de la collection (`projects/<id>/assets/…`) ; une URL absolue est gardée.
 */
export function pickCover(project, id, explicitOnly = false) {
  const assets = Array.isArray(project?.assets) ? project.assets : [];
  const chosen = assets.find((a) => a.id === project?.cover?.assetId) ?? (explicitOnly ? undefined : assets.find((a) => a.type === 'image'));
  if (!chosen?.src) return undefined;
  return /^(https?:)?\/\//i.test(chosen.src) ? chosen.src : `projects/${id}/${chosen.src}`;
}

const defined = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));

/**
 * Entrée du catalogue pour un projet publié. Les options passées l'emportent ; sinon tout ce qui est déjà
 * dans l'entrée existante est CONSERVÉ (titre, textes, contenus complémentaires, bande-son, surcharges de
 * séquences…) : republier n'écrase jamais une saisie à la main. Seule exception : une couverture choisie
 * dans le studio suit le projet — sauf si l'entrée a une vignette (`thumbnail`) posée à la main.
 */
export function buildProjectEntry(project, id, options = {}, existing = {}) {
  const studioCover = pickCover(project, id, true);
  const entry = {
    ...existing,
    id,
    title: options.title ?? existing.title ?? project?.title ?? id,
    ...defined({
      subtitle: options.subtitle,
      year: options.year,
      description: options.description,
      overview: options.overview,
      tags: options.tags,
      format: options.format,
      sequenceLabel: options.sequenceLabel,
      player: options.player,
    }),
    cover: options.cover ?? studioCover ?? existing.cover ?? (existing.thumbnail ? undefined : pickCover(project, id)),
    path: `projects/${id}/${SEQUENCE_FILE}`,
  };
  return defined(entry);
}

/** Ajoute l'entrée (en fin de liste) ou remplace celle de même `id` (à sa place). Ne modifie pas `catalog`. */
export function upsertProject(catalog, entry) {
  const projects = Array.isArray(catalog?.projects) ? [...catalog.projects] : [];
  const index = projects.findIndex((p) => (p.id ?? p.slug) === entry.id || p.slug === entry.id);
  if (index >= 0) projects[index] = entry;
  else projects.push(entry);
  return { ...catalog, projects };
}

/** Catalogue d'une nouvelle collection. */
export function emptyCollectionCatalog(slug, options = {}) {
  return defined({
    id: slug,
    title: options.title ?? slug.toUpperCase(),
    description: options.description ?? '',
    thumbnail: options.thumbnail,
    projects: [],
  });
}

/** `data/site.json` avec la collection publiée (ajoutée en fin de liste si elle n'y est pas). */
export function withCollection(site, slug) {
  const collections = Array.isArray(site?.collections) ? site.collections : [];
  return collections.includes(slug) ? site : { ...site, collections: [...collections, slug] };
}
