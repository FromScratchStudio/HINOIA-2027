export type AssetType = "image" | "gif" | "video";

export interface ShowcaseItem {
  id: string;
  type: AssetType;
  src: string;
  alt: string;
  poster?: string; // for video
}

/** Les formes que peut prendre une feuille de fin de parcours. */
export type EntryKind = "html" | "text" | "image" | "audio" | "pdf" | "chapter" | "link" | "video" | "turbomedia";

interface EntryBase {
  id: string;
  slug: string;
  title: string;
  description?: string;
  /** Image révélée au survol de la tuile ; à défaut, celle du projet. */
  thumbnail?: string;
}

/** Page rédigée. Le HTML vient du dépôt (data/site.json), donc de source sûre. */
export interface HtmlInlineEntry extends EntryBase {
  kind: "html";
  source: "inline";
  html: string;
}

/** Page HTML statique embarquée depuis les assets publics. */
export interface HtmlAssetEntry extends EntryBase {
  kind: "html";
  source: "asset";
  file: string;
}

/** Page HTML externe référencée pour aperçu intégré. */
export interface HtmlReferenceEntry extends EntryBase {
  kind: "html";
  source: "reference";
  url: string;
}

export type HtmlEntry = HtmlInlineEntry | HtmlAssetEntry | HtmlReferenceEntry;

export interface TextEntry extends EntryBase {
  kind: "text";
  text: string;
}

export interface ImageEntry extends EntryBase {
  kind: "image";
  images: { src: string; alt?: string }[];
}

export interface AudioEmbedEntry extends EntryBase {
  kind: "audio";
  source: "embed";
  embed: string;
}

export interface AudioTracksEntry extends EntryBase {
  kind: "audio";
  source: "tracks";
  tracks: { src: string; title?: string }[];
}

export type AudioEntry = AudioEmbedEntry | AudioTracksEntry;

export interface PdfEntry extends EntryBase {
  kind: "pdf";
  file: string;
  pageCount?: number;
}

/** Chapitre illustré : une suite de planches lues verticalement. */
export interface ChapterEntry extends EntryBase {
  kind: "chapter";
  pages: string[];
}

export interface LinkEntry extends EntryBase {
  kind: "link";
  url: string;
  label?: string;
}

/** Vidéo : un fichier lu nativement, ou un lecteur externe intégré (YouTube, Vimeo…). */
export interface VideoEntry extends EntryBase {
  kind: "video";
  src?: string;
  poster?: string;
  embed?: string;
}

/**
 * Réglages du lecteur turbomédia qu'un catalogue peut fixer par projet (liste blanche, voir
 * `TURBOMEDIA_PLAYER_OPTION_KEYS`). Les mêmes clés que le catalogue HINOIA-CATALOG.
 */
export interface TurboMediaPlayerSettings {
  mode?: "step" | "continuous";
  loop?: boolean;
  controls?: boolean;
  startOverlay?: boolean;
  keyboard?: boolean;
  clickToAdvance?: boolean;
  preload?: boolean;
  splashMinMs?: number;
  deformBackend?: string;
  annotations?: boolean;
  recording?: boolean;
  recordMicrophone?: boolean;
}

/** Une séquence d'un projet turbomédia, telle que l'affiche le sommaire du lecteur. */
export interface TurboMediaSequenceSummary {
  /** Position dans le `sequence.json` (0-based) : c'est elle que reçoit le lecteur. */
  index: number;
  id: string;
  name: string;
  /** Durée en millisecondes. */
  duration: number;
}

/**
 * Lecture d'un projet exporté par TurboMédia Studio (`sequence.json` + `assets/`).
 *   · `sequence` défini : un chapitre / épisode — une seule séquence du projet est lue ;
 *   · `sequence` absent : tout le projet (one-shot), avec le sommaire de ses séquences.
 */
export interface TurboMediaEntry extends EntryBase {
  kind: "turbomedia";
  /** URL du `sequence.json`, depuis la racine du site (sans préfixe de déploiement) ou absolue. */
  src: string;
  sequence?: number;
  /** Libellé d'unité affiché au-dessus du titre (« Chapitre 02 », « Épisode 01 »…). */
  unit?: string;
  /** Durée de lecture en millisecondes (la séquence, ou tout le projet). */
  duration?: number;
  /** Format de la scène, pour réserver la bonne hauteur avant le chargement. */
  stage?: { width: number; height: number };
  /** Sommaire du projet : seulement pour une lecture complète (one-shot). */
  sequences?: TurboMediaSequenceSummary[];
  player?: TurboMediaPlayerSettings;
}

export type Entry = HtmlEntry | TextEntry | ImageEntry | AudioEntry | PdfEntry | ChapterEntry | LinkEntry | VideoEntry | TurboMediaEntry;

/** Nature d'un projet : décide de la façon dont ses contenus sont présentés. */
export type ProjectFormat = "series" | "oneshot" | "wall" | "video" | "mixed";

export interface SoundtrackTrack {
  id: string;
  title: string;
  src: string;
  artist?: string;
  duration?: string;
  description?: string;
}

export interface Project {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnail: string;
  tags: string[];
  overview: string;
  format?: ProjectFormat;
  /** Unité de lecture des séquences turbomédia (« Chapitre », « Épisode »…) ; sinon déduite du format. */
  sequenceLabel?: string;
  soundtrack?: SoundtrackTrack[];
  /** Troisième niveau de grille ; chaque élément est une feuille lisible. */
  entries: Entry[];
}

export interface Collection {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnail: string;
  projects: Project[];
}

/**
 * `data/site.json` : la vitrine, et l'ordre de publication des collections. Chaque collection est
 * décrite par son propre `public/catalogs/<slug>/collection-catalog.json` (voir `src/lib/catalog.ts`).
 */
export interface SiteConfig {
  showcase: ShowcaseItem[];
  /** Slugs des collections publiées, dans l'ordre de la grille. */
  collections: string[];
}

export interface SiteData {
  showcase: ShowcaseItem[];
  collections: Collection[];
}
