import { describe, it, expect } from "vitest";
import * as lib from "../../scripts/catalog-lib.mjs";
import * as siteCatalog from "@/lib/catalog";

const project = {
  title: "Itinérance",
  assets: [
    { id: "a", type: "image", src: "assets/a.jpg" },
    { id: "c", type: "image", src: "assets/cover.jpg" },
  ],
  cover: { assetId: "c" },
  sequences: [],
};

describe("scripts de publication", () => {
  it("partagent les noms de fichiers du site", () => {
    expect(lib.CATALOGS_DIR).toBe(siteCatalog.CATALOGS_DIR);
    expect(lib.COLLECTION_CATALOG_FILE).toBe(siteCatalog.COLLECTION_CATALOG_FILE);
    expect(lib.SEQUENCE_FILE).toBe(siteCatalog.TURBOMEDIA_SEQUENCE_FILE);
  });

  it("buildProjectEntry : première publication depuis le projet du studio", () => {
    expect(lib.buildProjectEntry(project, "itinerance", { format: "series", tags: ["BD"] })).toEqual({
      id: "itinerance",
      title: "Itinérance",
      format: "series",
      tags: ["BD"],
      cover: "projects/itinerance/assets/cover.jpg",
      path: "projects/itinerance/sequence.json",
    });
  });

  it("buildProjectEntry : republier conserve la saisie à la main (textes, contenus, bande-son, vignette)", () => {
    const existing = {
      id: "itinerance",
      slug: "itinerance",
      title: "Itinérance (titre édité)",
      overview: "Long texte.",
      thumbnail: "/assets/collections/norush/thumbnails/itinerance.jpg",
      entries: [{ id: "e", slug: "scenario", kind: "text", title: "Scénario", text: "…" }],
      soundtrack: [{ id: "s", title: "Piste", src: "/a.mp3" }],
      sequences: { s1: { title: "Pilote" } },
    };
    const entry = lib.buildProjectEntry({ ...project, cover: undefined }, "itinerance", { year: "2027" }, existing);
    expect(entry).toMatchObject({ ...existing, year: "2027", path: "projects/itinerance/sequence.json" });
    expect(entry.cover).toBeUndefined(); // la vignette posée à la main l'emporte sur « la première image »
  });

  it("upsertProject remplace à sa place, ou ajoute en fin de liste", () => {
    const catalog = { title: "NORUSH", projects: [{ id: "a" }, { id: "b", title: "B" }] };
    expect(lib.upsertProject(catalog, { id: "b", title: "B2" }).projects).toEqual([{ id: "a" }, { id: "b", title: "B2" }]);
    expect(lib.upsertProject(catalog, { id: "c" }).projects.map((p: { id: string }) => p.id)).toEqual(["a", "b", "c"]);
    expect(catalog.projects).toHaveLength(2);
  });

  it("sidecarScript écrit le jumeau .js lisible en file://, sans pouvoir fermer une balise script", () => {
    const script = lib.sidecarScript({ text: "</script>\u2028" });
    expect(script).toBe('window.__HINOIA_DATA__ = {"text":"\\u003c/script>\\u2028"};\n');
    const window: Record<string, unknown> = {};
    new Function("window", script)(window);
    expect(window.__HINOIA_DATA__).toEqual({ text: "</script>\u2028" });
  });

  it("withCollection publie une nouvelle collection en fin de liste, une seule fois", () => {
    const site = { showcase: [], collections: ["norush"] };
    expect(lib.withCollection(site, "norush")).toBe(site);
    expect(lib.withCollection(site, "las-casas").collections).toEqual(["norush", "las-casas"]);
  });
});
