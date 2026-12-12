/**
 * Catalogues de collection : chaque collection vit dans son propre dossier
 *
 *   public/catalogs/<collection>/
 *     collection-catalog.json        ← description de la collection et de ses projets (à éditer)
 *     collection-catalog.js          ← jumeau généré (`window.__HINOIA_DATA__ = …`, lisible en file://)
 *     projects/<projet>/             ← l'export de TurboMédia Studio, tel quel
 *       sequence.json · sequence.js · assets/…
 *
 * Le format reprend celui de `catalogue.json` de HINOIA-CATALOG (id, title, path, cover, player…) et
 * l'étend des champs du site (slug, format, overview, soundtrack, entries…) : un dossier de collection
 * reste lisible par le catalogue autonome.
 *
 * Les chapitres et épisodes ne sont pas listés à la main : ce sont les séquences du turbomédia. Ce
 * module traduit un catalogue (et les `sequence.json` qu'il référence) en `Collection` du site. Il
 * n'accède pas au disque : la lecture des fichiers est injectée (`readJson`), voir `src/lib/data.ts`.
 */
import type {
  Collection,
  Entry,
  Project,
  ProjectFormat,
  SoundtrackTrack,
  TurboMediaEntry,
  TurboMediaPlayerSettings,
  TurboMediaSequenceSummary,
} from "@/types";

/** Dossier public des collections, et noms de fichiers du contrat avec TurboMédia Studio / HINOIA-CATALOG. */
export const CATALOGS_DIR = "catalogs";
export const COLLECTION_CATALOG_FILE = "collection-catalog.json";
export const TURBOMEDIA_SEQUENCE_FILE = "sequence.json";

export const TURBOMEDIA_PLAYER_OPTION_KEYS = [
  "mode",
  "loop",
  "controls",
  "startOverlay",
  "keyboard",
  "clickToAdvance",
  "preload",
  "splashMinMs",
  "deformBackend",
  "annotations",
  "recording",
  "recordMicrophone",
] as const satisfies readonly (keyof TurboMediaPlayerSettings)[];

const FORMATS: readonly ProjectFormat[] = ["series", "oneshot", "wall", "video", "mixed"];

/** Unité de lecture d'une séquence selon le format du projet (surchargeable par `sequenceLabel`). */
const SEQUENCE_LABEL: Record<ProjectFormat, string> = {
  series: "Chapitre",
  video: "Épisode",
  oneshot: "Séquence",
  wall: "Séquence",
  mixed: "Séquence",
};

/** Slug de l'entrée de lecture complète d'un one-shot. */
export const ONESHOT_ENTRY_SLUG = "lecture";

// ─── Formes brutes (JSON) ────────────────────────────────────────────────────

/** Surcharge éditoriale d'une séquence, par `id` de séquence (ou par numéro, « 1 », « 2 »…). */
export interface RawSequenceOverride {
  slug?: string;
  title?: string;
  description?: string;
  thumbnail?: string;
  /** Séquence non publiée (brouillon, bonus pas encore prêt…). */
  hidden?: boolean;
}

export interface RawCatalogProject {
  id?: string;
  slug?: string;
  title?: string;
  subtitle?: string;
  year?: string | number;
  description?: string;
  overview?: string;
  tags?: string[];
  cover?: string;
  thumbnail?: string;
  format?: string;
  /** `sequence.json` de l'export TurboMédia Studio (relatif au catalogue, ou URL). */
  path?: string;
  player?: Record<string, unknown>;
  /** Nom de l'unité de lecture (« Chapitre », « Épisode »…) ; sinon déduit du format. */
  sequenceLabel?: string;
  sequences?: Record<string, RawSequenceOverride>;
  /** Contenus complémentaires (« Autour du projet ») : mêmes formes que les feuilles du site. */
  entries?: unknown[];
  soundtrack?: SoundtrackTrack[];
}

export interface RawCollectionCatalog {
  id?: string;
  slug?: string;
  title?: string;
  description?: string;
  /** Nom HINOIA-CATALOG de la description. */
  tagline?: string;
  thumbnail?: string;
  cover?: string;
  projects?: RawCatalogProject[];
}

/** Le strict nécessaire d'un `sequence.json` exporté par TurboMédia Studio. */
export interface TurboMediaDocument {
  format?: string;
  title?: string;
  stage?: { width?: number; height?: number };
  assets?: { id?: string; type?: string; src?: string }[];
  cover?: { assetId?: string };
  sequenceCoversEnabled?: boolean;
  sequences?: { id?: string; name?: string; duration?: number; cover?: { assetId?: string } }[];
}

export interface CatalogContext {
  /** Slug imposé par le dossier de la collection. */
  slug: string;
  /** URL (depuis la racine du site) du dossier du catalogue, terminée par `/`. */
  baseUrl: string;
  /** Lit un JSON du site par son URL racine (`/catalogs/…`) ; `null` s'il est absent ou illisible. */
  readJson: (url: string) => unknown;
}

export interface NormalizedCatalog {
  collection: Collection;
  warnings: string[];
}

// ─── Utilitaires ─────────────────────────────────────────────────────────────

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/** « Les Ombres d'été » → « les-ombres-d-ete » (même règle que HINOIA-CATALOG). */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const isAbsolute = (path: string) => /^([a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(path);

/**
 * Résout un chemin écrit dans un catalogue (ou dans un `sequence.json`) par rapport à son dossier.
 * Les chemins absolus (`/assets/…`, `https://…`, `data:`…) passent tels quels.
 */
export function resolveCatalogPath(path: string, baseUrl: string): string;
export function resolveCatalogPath(path: string | undefined, baseUrl: string): string | undefined;
export function resolveCatalogPath(path: string | undefined, baseUrl: string): string | undefined {
  if (!path) return path;
  if (isAbsolute(path)) return path;
  const url = new URL(path, new URL(baseUrl, "http://site.invalid"));
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Dossier d'une URL de fichier (`/a/b/sequence.json` → `/a/b/`). */
export const dirnameUrl = (url: string) => url.slice(0, url.lastIndexOf("/") + 1);

/** « 1:05 » ou « 12 s » à partir de millisecondes. */
export function formatDuration(ms: number | undefined): string {
  const seconds = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function pickPlayer(raw: unknown): TurboMediaPlayerSettings | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const player: Record<string, unknown> = {};
  for (const key of TURBOMEDIA_PLAYER_OPTION_KEYS) if (key in raw) player[key] = (raw as Record<string, unknown>)[key];
  return Object.keys(player).length ? (player as TurboMediaPlayerSettings) : undefined;
}

/** Rend un slug unique dans `taken` (« chapitre », « chapitre-2 »…) et le réserve. */
function claimSlug(wanted: string, taken: Set<string>): string {
  const base = wanted || "contenu";
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  taken.add(slug);
  return slug;
}

/** Chemins d'une feuille écrite à la main : relatifs au catalogue, comme le reste. */
function resolveEntryPaths(entry: Record<string, unknown>, baseUrl: string): Record<string, unknown> {
  const out: Record<string, unknown> = { ...entry };
  for (const key of ["thumbnail", "file", "src", "poster"] as const) {
    if (typeof out[key] === "string") out[key] = resolveCatalogPath(out[key] as string, baseUrl);
  }
  if (out.kind === "html" && out.source === "reference" && typeof out.url === "string") out.url = resolveCatalogPath(out.url, baseUrl);
  if (Array.isArray(out.pages)) out.pages = out.pages.map((p) => (typeof p === "string" ? resolveCatalogPath(p, baseUrl) : p));
  if (Array.isArray(out.images)) out.images = out.images.map((i) => (i && typeof i === "object" && typeof i.src === "string" ? { ...i, src: resolveCatalogPath(i.src, baseUrl) } : i));
  if (Array.isArray(out.tracks)) out.tracks = out.tracks.map((t) => (t && typeof t === "object" && typeof t.src === "string" ? { ...t, src: resolveCatalogPath(t.src, baseUrl) } : t));
  return out;
}

// ─── Turbomédia ──────────────────────────────────────────────────────────────

/** Ce qu'on retient d'un `sequence.json` pour construire les feuilles. */
export interface TurboMediaInfo {
  src: string;
  title?: string;
  stage?: { width: number; height: number };
  cover?: string;
  sequences: (TurboMediaSequenceSummary & { cover?: string })[];
}

/** Résume un `sequence.json` (`src` : son URL racine). `null` si ce n'est pas un projet turbomédia. */
export function readTurboMedia(doc: unknown, src: string): TurboMediaInfo | null {
  if (!doc || typeof doc !== "object") return null;
  const data = doc as TurboMediaDocument;
  if (!Array.isArray(data.sequences)) return null;
  const base = dirnameUrl(src);
  const assetSrc = (assetId: string | undefined) => {
    const asset = assetId ? data.assets?.find((a) => a?.id === assetId) : undefined;
    return asset?.src ? resolveCatalogPath(asset.src, base) : undefined;
  };
  const { width, height } = data.stage ?? {};
  return {
    src,
    title: text(data.title),
    stage: Number(width) > 0 && Number(height) > 0 ? { width: Number(width), height: Number(height) } : undefined,
    cover: assetSrc(data.cover?.assetId),
    sequences: data.sequences.map((sequence, index) => ({
      index,
      id: text(sequence?.id) ?? `sequence-${index + 1}`,
      name: text(sequence?.name) ?? `Séquence ${index + 1}`,
      duration: Math.max(0, Number(sequence?.duration) || 0),
      cover: data.sequenceCoversEnabled ? assetSrc(sequence?.cover?.assetId) : undefined,
    })),
  };
}

/**
 * Feuilles turbomédia d'un projet :
 *   · one-shot : une seule lecture de tout le projet (slug `lecture`) ;
 *   · sinon : une feuille par séquence publiée — les chapitres (série) ou épisodes (vidéo).
 */
export function turboMediaEntries(
  info: TurboMediaInfo,
  project: { id: string; title: string; format: ProjectFormat; thumbnail?: string; description?: string },
  options: { label?: string; overrides?: Record<string, RawSequenceOverride>; player?: TurboMediaPlayerSettings; taken: Set<string> }
): TurboMediaEntry[] {
  const label = options.label ?? SEQUENCE_LABEL[project.format];
  const overrides = options.overrides ?? {};
  const visible = info.sequences.filter((s) => !(overrides[s.id] ?? overrides[String(s.index + 1)])?.hidden);
  const common = { src: info.src, stage: info.stage, player: options.player };

  if (project.format === "oneshot") {
    const duration = visible.reduce((sum, s) => sum + s.duration, 0);
    return [
      {
        ...common,
        id: `${project.id}--turbomedia`,
        slug: claimSlug(ONESHOT_ENTRY_SLUG, options.taken),
        kind: "turbomedia",
        title: project.title,
        description: project.description,
        thumbnail: info.cover ?? project.thumbnail,
        unit: "One-shot",
        duration,
        sequences: visible.map(({ index, id, name, duration }) => ({ index, id, name, duration })),
      },
    ];
  }

  return visible.map((sequence, position) => {
    const override = overrides[sequence.id] ?? overrides[String(sequence.index + 1)] ?? {};
    const number = String(position + 1).padStart(2, "0");
    const title = text(override.title) ?? sequence.name;
    return {
      ...common,
      id: `${project.id}--${sequence.id}`,
      slug: claimSlug(text(override.slug) ?? slugify(title), options.taken),
      kind: "turbomedia",
      title,
      description: text(override.description) ?? formatDuration(sequence.duration),
      thumbnail: override.thumbnail ?? sequence.cover ?? info.cover ?? project.thumbnail,
      unit: `${label} ${number}`,
      duration: sequence.duration,
      sequence: sequence.index,
    } satisfies TurboMediaEntry;
  });
}

/** Libellé pluriel de l'unité de lecture d'un projet (« Chapitres », « Épisodes »…). */
export function sequenceHeading(format: ProjectFormat | undefined, label?: string): string {
  return `${label ?? SEQUENCE_LABEL[format ?? "mixed"]}s`;
}

// ─── Catalogue ───────────────────────────────────────────────────────────────

/**
 * Traduit un `collection-catalog.json` en collection du site. Un projet sans `id`/`slug` ou sans titre
 * est écarté (avec un avertissement) plutôt que de faire échouer le site ; un slug en double aussi.
 */
export function normalizeCollectionCatalog(raw: unknown, context: CatalogContext): NormalizedCatalog {
  const warnings: string[] = [];
  const source = (raw && typeof raw === "object" ? raw : {}) as RawCollectionCatalog;
  const { baseUrl } = context;
  const seen = new Set<string>();
  const projects: Project[] = [];

  (Array.isArray(source.projects) ? source.projects : []).forEach((rawProject, index) => {
    const slug = text(rawProject?.slug) ?? text(rawProject?.id);
    const title = text(rawProject?.title);
    if (!slug || !title) return void warnings.push(`Projet n°${index + 1} ignoré : « id » (ou « slug ») et « title » sont requis.`);
    if (seen.has(slug)) return void warnings.push(`Projet « ${slug} » en double ignoré.`);
    seen.add(slug);

    const path = text(rawProject.path);
    const src = path ? resolveCatalogPath(path, baseUrl) : undefined;
    const info = src ? readTurboMedia(context.readJson(src), src) : null;
    if (src && !info) warnings.push(`Projet « ${slug} » : turbomédia introuvable ou illisible (${src}).`);

    const declared = text(rawProject.format) as ProjectFormat | undefined;
    if (declared && !FORMATS.includes(declared)) warnings.push(`Projet « ${slug} » : format « ${declared} » inconnu, remplacé par le format par défaut.`);
    // Par défaut, un turbomédia d'une seule séquence est un one-shot ; plusieurs séquences font une série.
    const format: ProjectFormat =
      declared && FORMATS.includes(declared) ? declared : info ? (info.sequences.length > 1 ? "series" : "oneshot") : "mixed";

    const thumbnail =
      resolveCatalogPath(text(rawProject.thumbnail) ?? text(rawProject.cover), baseUrl) ?? info?.cover ?? "";
    const description = text(rawProject.description) ?? text(rawProject.subtitle) ?? "";
    const id = text(rawProject.id) ?? slug;

    // Feuilles écrites à la main d'abord réservées : leurs slugs sont des URL déjà publiées.
    const manual = (Array.isArray(rawProject.entries) ? rawProject.entries : [])
      .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === "object")
      .map((e) => resolveEntryPaths(e, baseUrl) as unknown as Entry);
    const taken = new Set(manual.map((e) => e.slug));
    const sequenced = info
      ? turboMediaEntries(
          info,
          { id, title, format, thumbnail: thumbnail || undefined, description: description || undefined },
          { label: text(rawProject.sequenceLabel), overrides: rawProject.sequences, player: pickPlayer(rawProject.player), taken }
        )
      : [];
    // Le turbomédia (chapitres, épisodes, lecture du one-shot) passe devant les contenus complémentaires.
    const entries = [...sequenced, ...(manual.map((e) => withTurboMediaInfo(e, context, warnings)) as Entry[])];

    const tags = Array.isArray(rawProject.tags) ? rawProject.tags.map(text).filter((t): t is string => Boolean(t)) : [];

    projects.push({
      id,
      slug,
      title,
      description,
      thumbnail,
      tags,
      overview: text(rawProject.overview) ?? description,
      format,
      ...(text(rawProject.sequenceLabel) ? { sequenceLabel: text(rawProject.sequenceLabel) } : {}),
      ...(Array.isArray(rawProject.soundtrack) && rawProject.soundtrack.length
        ? { soundtrack: rawProject.soundtrack.map((t) => ({ ...t, src: resolveCatalogPath(t.src, baseUrl) })) }
        : {}),
      entries,
    });
  });

  const collection: Collection = {
    id: text(source.id) ?? context.slug,
    slug: context.slug,
    title: text(source.title) ?? context.slug,
    description: text(source.description) ?? text(source.tagline) ?? "",
    thumbnail: resolveCatalogPath(text(source.thumbnail) ?? text(source.cover), baseUrl) ?? "",
    projects,
  };
  if (text(source.slug) && text(source.slug) !== context.slug) {
    warnings.push(`« slug » (${source.slug}) ignoré : c'est le nom du dossier (${context.slug}) qui fait foi.`);
  }
  return { collection, warnings };
}

/**
 * Une feuille `turbomedia` écrite à la main (bonus, teaser…) : complétée par son `sequence.json`
 * (format de scène, sommaire) quand il est lisible.
 */
function withTurboMediaInfo(entry: Entry, context: CatalogContext, warnings: string[]): Entry {
  if (entry.kind !== "turbomedia" || typeof entry.src !== "string") return entry;
  const info = readTurboMedia(context.readJson(entry.src), entry.src);
  if (!info) {
    warnings.push(`Feuille « ${entry.slug} » : turbomédia introuvable ou illisible (${entry.src}).`);
    return entry;
  }
  const sequence = Number.isInteger(entry.sequence) ? info.sequences[entry.sequence!] : undefined;
  return {
    ...entry,
    player: pickPlayer(entry.player),
    stage: entry.stage ?? info.stage,
    thumbnail: entry.thumbnail ?? sequence?.cover ?? info.cover,
    duration: entry.duration ?? (sequence ? sequence.duration : info.sequences.reduce((sum, s) => sum + s.duration, 0)),
    sequences: sequence ? undefined : entry.sequences ?? info.sequences.map(({ index, id, name, duration }) => ({ index, id, name, duration })),
  };
}
