// Données du site, lues au build (export statique) : jamais importé par un composant client.
//   · data/site.json : vitrine + ordre des collections publiées ;
//   · public/catalogs/<slug>/collection-catalog.json : chaque collection et ses projets ;
//   · les sequence.json des exports TurboMédia Studio qu'ils référencent (chapitres, épisodes).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Collection, SiteConfig, SiteData } from "@/types";
import siteConfig from "../../data/site.json";
import { CATALOGS_DIR, COLLECTION_CATALOG_FILE, normalizeCollectionCatalog } from "@/lib/catalog";

const PUBLIC_DIR = join(process.cwd(), "public");

/** Lit un JSON de `public/` par son URL racine (`/catalogs/…`). `null` s'il manque, est distant ou illisible. */
function readPublicJson(url: string): unknown {
  if (!url.startsWith("/") || url.startsWith("//")) return null;
  const file = join(PUBLIC_DIR, ...decodeURI(url.split(/[?#]/)[0]).split("/").filter(Boolean));
  if (!file.startsWith(PUBLIC_DIR) || !existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function loadCollection(slug: string): Collection | null {
  const baseUrl = `/${CATALOGS_DIR}/${slug}/`;
  const raw = readPublicJson(`${baseUrl}${COLLECTION_CATALOG_FILE}`);
  if (raw === null) {
    console.warn(`[catalogue] Collection « ${slug} » ignorée : ${baseUrl}${COLLECTION_CATALOG_FILE} introuvable ou illisible.`);
    return null;
  }
  const { collection, warnings } = normalizeCollectionCatalog(raw, { slug, baseUrl, readJson: readPublicJson });
  for (const warning of warnings) console.warn(`[catalogue ${slug}] ${warning}`);
  return collection;
}

let cache: SiteData | null = null;

export function getSiteData(): SiteData {
  // En développement, les catalogues sont relus à chaque rendu : une modification se voit sans redémarrer.
  if (cache && process.env.NODE_ENV === "production") return cache;
  const config = siteConfig as SiteConfig;
  const slugs = [...new Set(config.collections)];
  cache = {
    showcase: config.showcase,
    collections: slugs.map(loadCollection).filter((c): c is Collection => c !== null),
  };
  return cache;
}

export function getCollections() {
  return getSiteData().collections;
}

export function getCollection(slug: string) {
  return getCollections().find((c) => c.slug === slug) ?? null;
}

export function getProject(collectionSlug: string, projectSlug: string) {
  const collection = getCollection(collectionSlug);
  if (!collection) return null;
  return collection.projects.find((p) => p.slug === projectSlug) ?? null;
}

export function getEntry(
  collectionSlug: string,
  projectSlug: string,
  entrySlug: string
) {
  const project = getProject(collectionSlug, projectSlug);
  if (!project) return null;
  return project.entries.find((e) => e.slug === entrySlug) ?? null;
}

export function getShowcase() {
  return getSiteData().showcase;
}
