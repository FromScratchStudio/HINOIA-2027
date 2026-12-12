import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  formatDuration,
  normalizeCollectionCatalog,
  readTurboMedia,
  resolveCatalogPath,
  sequenceHeading,
  slugify,
  type TurboMediaDocument,
} from "@/lib/catalog";
import type { TurboMediaEntry } from "@/types";

// Export réel de TurboMédia Studio (projet d'exemple de HINOIA-CATALOG) : deux séquences, « Titre » et « Logo ».
const FIXTURE = JSON.parse(readFileSync(join(__dirname, "fixtures/turbomedia/sequence.json"), "utf8")) as TurboMediaDocument;

const BASE = "/catalogs/norush/";

/** `readJson` injecté : un dictionnaire d'URL racine → JSON. */
function files(map: Record<string, unknown>) {
  return (url: string) => map[url] ?? null;
}

function normalize(raw: unknown, json: Record<string, unknown> = {}) {
  return normalizeCollectionCatalog(raw, { slug: "norush", baseUrl: BASE, readJson: files(json) });
}

const threeSequences: TurboMediaDocument = {
  format: "turbomedia",
  title: "Itinérance",
  stage: { width: 1080, height: 1920 },
  assets: [
    { id: "cover", type: "image", src: "assets/cover.jpg" },
    { id: "c2", type: "image", src: "assets/chap-2.jpg" },
  ],
  cover: { assetId: "cover" },
  sequenceCoversEnabled: true,
  sequences: [
    { id: "s1", name: "Le départ", duration: 65000 },
    { id: "s2", name: "L'Embassy", duration: 12000, cover: { assetId: "c2" } },
    { id: "s3", name: "Brouillon", duration: 3000 },
  ],
};

describe("utilitaires", () => {
  it("slugify suit la règle de HINOIA-CATALOG", () => {
    expect(slugify("Les Ombres d'été")).toBe("les-ombres-d-ete");
    expect(slugify("  Épisode 1 : L'aube  ")).toBe("episode-1-l-aube");
  });

  it("resolveCatalogPath résout les chemins relatifs au dossier et garde les absolus", () => {
    expect(resolveCatalogPath("projects/a/sequence.json", BASE)).toBe("/catalogs/norush/projects/a/sequence.json");
    expect(resolveCatalogPath("./projects/../cover.jpg", BASE)).toBe("/catalogs/norush/cover.jpg");
    expect(resolveCatalogPath("/assets/x.jpg", BASE)).toBe("/assets/x.jpg");
    expect(resolveCatalogPath("https://cdn.example/x.jpg", BASE)).toBe("https://cdn.example/x.jpg");
    expect(resolveCatalogPath(undefined, BASE)).toBeUndefined();
  });

  it("formatDuration et sequenceHeading", () => {
    expect(formatDuration(12000)).toBe("12 s");
    expect(formatDuration(65000)).toBe("1:05");
    expect(sequenceHeading("series")).toBe("Chapitres");
    expect(sequenceHeading("video")).toBe("Épisodes");
    expect(sequenceHeading("series", "Partie")).toBe("Parties");
  });

  it("readTurboMedia résume un export du studio, chemins relatifs au sequence.json", () => {
    const info = readTurboMedia(FIXTURE, "/catalogs/norush/projects/demo/sequence.json");
    expect(info?.stage).toEqual({ width: 1280, height: 720 });
    expect(info?.sequences.map((s) => s.name)).toEqual(["Titre", "Logo"]);
    expect(readTurboMedia({ title: "pas un turbomédia" }, "/x/sequence.json")).toBeNull();
    const withCovers = readTurboMedia(threeSequences, "/catalogs/norush/projects/itinerance/sequence.json");
    expect(withCovers?.cover).toBe("/catalogs/norush/projects/itinerance/assets/cover.jpg");
    expect(withCovers?.sequences[1].cover).toBe("/catalogs/norush/projects/itinerance/assets/chap-2.jpg");
  });
});

describe("normalizeCollectionCatalog", () => {
  it("lit la collection (le dossier fait foi pour le slug) avec les noms HINOIA-CATALOG", () => {
    const { collection, warnings } = normalize({ slug: "autre", title: "NORUSH", tagline: "Accroche", cover: "cover.jpg", projects: [] });
    expect(collection).toMatchObject({ id: "norush", slug: "norush", title: "NORUSH", description: "Accroche", thumbnail: "/catalogs/norush/cover.jpg" });
    expect(warnings).toHaveLength(1);
  });

  it("une série : chaque séquence devient un chapitre, dans l'ordre, avant les contenus complémentaires", () => {
    const { collection, warnings } = normalize(
      {
        projects: [
          {
            id: "itinerance",
            title: "Itinérance",
            format: "series",
            path: "projects/itinerance/sequence.json",
            player: { mode: "continuous", loop: true, unknown: 1 },
            entries: [{ id: "e1", slug: "scenario", kind: "text", title: "Scénario", text: "…" }],
          },
        ],
      },
      { "/catalogs/norush/projects/itinerance/sequence.json": threeSequences }
    );
    expect(warnings).toEqual([]);
    const project = collection.projects[0];
    expect(project.thumbnail).toBe("/catalogs/norush/projects/itinerance/assets/cover.jpg");
    expect(project.entries.map((e) => e.slug)).toEqual(["le-depart", "l-embassy", "brouillon", "scenario"]);
    const [first, second] = project.entries as TurboMediaEntry[];
    expect(first).toMatchObject({
      kind: "turbomedia",
      title: "Le départ",
      unit: "Chapitre 01",
      sequence: 0,
      duration: 65000,
      description: "1:05",
      src: "/catalogs/norush/projects/itinerance/sequence.json",
      stage: { width: 1080, height: 1920 },
      player: { mode: "continuous", loop: true },
    });
    expect(second.thumbnail).toBe("/catalogs/norush/projects/itinerance/assets/chap-2.jpg");
  });

  it("surcharges de séquence : titre, slug, description, séquence masquée ; un format vidéo donne des épisodes", () => {
    const { collection } = normalize(
      {
        projects: [
          {
            id: "itinerance",
            title: "Itinérance",
            format: "video",
            path: "projects/itinerance/sequence.json",
            sequences: { s1: { title: "Pilote", slug: "pilote", description: "Tout commence." }, "3": { hidden: true } },
          },
        ],
      },
      { "/catalogs/norush/projects/itinerance/sequence.json": threeSequences }
    );
    const entries = collection.projects[0].entries as TurboMediaEntry[];
    expect(entries.map((e) => [e.slug, e.unit, e.title])).toEqual([
      ["pilote", "Épisode 01", "Pilote"],
      ["l-embassy", "Épisode 02", "L'Embassy"],
    ]);
    expect(entries[0].description).toBe("Tout commence.");
  });

  it("un one-shot : une seule lecture de tout le projet, avec son sommaire", () => {
    const { collection } = normalize(
      { projects: [{ id: "demo", title: "Démo", format: "oneshot", description: "Court.", path: "projects/demo/sequence.json" }] },
      { "/catalogs/norush/projects/demo/sequence.json": FIXTURE }
    );
    const [entry] = collection.projects[0].entries as TurboMediaEntry[];
    expect(collection.projects[0].entries).toHaveLength(1);
    expect(entry).toMatchObject({ kind: "turbomedia", slug: "lecture", title: "Démo", unit: "One-shot", duration: 9000 });
    expect(entry.sequence).toBeUndefined();
    expect(entry.sequences?.map((s) => s.name)).toEqual(["Titre", "Logo"]);
  });

  it("format par défaut : one-shot pour une séquence, série au-delà, « mixed » sans turbomédia", () => {
    const one = { ...threeSequences, sequences: threeSequences.sequences!.slice(0, 1) };
    const { collection } = normalize(
      {
        projects: [
          { id: "a", title: "A", path: "a/sequence.json" },
          { id: "b", title: "B", path: "b/sequence.json" },
          { id: "c", title: "C", entries: [] },
        ],
      },
      { "/catalogs/norush/a/sequence.json": one, "/catalogs/norush/b/sequence.json": threeSequences }
    );
    expect(collection.projects.map((p) => p.format)).toEqual(["oneshot", "series", "mixed"]);
  });

  it("les slugs des feuilles écrites à la main sont prioritaires (URL déjà publiées)", () => {
    const { collection } = normalize(
      {
        projects: [
          {
            id: "p",
            title: "P",
            format: "series",
            path: "projects/p/sequence.json",
            entries: [{ id: "x", slug: "le-depart", kind: "link", title: "Lien", url: "https://example.org" }],
          },
        ],
      },
      { "/catalogs/norush/projects/p/sequence.json": threeSequences }
    );
    expect(collection.projects[0].entries.map((e) => e.slug)).toEqual(["le-depart-2", "l-embassy", "brouillon", "le-depart"]);
  });

  it("une feuille turbomédia écrite à la main (bonus) est complétée par son sequence.json, chemins relatifs résolus", () => {
    const { collection } = normalize(
      {
        projects: [
          {
            id: "p",
            title: "P",
            entries: [
              { id: "t", slug: "teaser", kind: "turbomedia", title: "Teaser", src: "bonus/sequence.json" },
              { id: "i", slug: "images", kind: "image", title: "Images", images: [{ src: "bonus/a.jpg" }] },
            ],
          },
        ],
      },
      { "/catalogs/norush/bonus/sequence.json": FIXTURE }
    );
    const [teaser, images] = collection.projects[0].entries;
    expect(teaser).toMatchObject({ src: "/catalogs/norush/bonus/sequence.json", stage: { width: 1280, height: 720 }, duration: 9000 });
    expect((teaser as TurboMediaEntry).sequences).toHaveLength(2);
    expect(images).toMatchObject({ images: [{ src: "/catalogs/norush/bonus/a.jpg" }] });
  });

  it("écarte les projets incomplets ou en double, et signale un turbomédia introuvable sans casser le site", () => {
    const { collection, warnings } = normalize({
      projects: [
        { title: "Sans id" },
        { id: "a", title: "A", path: "manquant/sequence.json", thumbnail: "/assets/a.jpg" },
        { id: "a", title: "Doublon" },
      ],
    });
    expect(collection.projects.map((p) => p.slug)).toEqual(["a"]);
    expect(collection.projects[0]).toMatchObject({ format: "mixed", entries: [], thumbnail: "/assets/a.jpg" });
    expect(warnings).toHaveLength(3);
  });
});
