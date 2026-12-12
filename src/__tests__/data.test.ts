import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import siteConfig from "../../data/site.json";
import {
  getSiteData,
  getCollections,
  getCollection,
  getProject,
  getEntry,
  getShowcase,
} from "@/lib/data";

describe("data helpers", () => {
  it("returns site data with showcase and collections", () => {
    const data = getSiteData();
    expect(data).toHaveProperty("showcase");
    expect(data).toHaveProperty("collections");
  });

  it("getShowcase returns an array", () => {
    const showcase = getShowcase();
    expect(Array.isArray(showcase)).toBe(true);
  });

  it("site.json lists collections by slug, each with its own collection catalog", () => {
    expect(siteConfig.collections.every((slug) => typeof slug === "string")).toBe(true);
    for (const slug of siteConfig.collections) {
      expect(existsSync(join(process.cwd(), "public", "catalogs", slug, "collection-catalog.json"))).toBe(true);
    }
    expect(getCollections().map((c) => c.slug)).toEqual(siteConfig.collections);
  });

  it("every turbomedia project points to an exported sequence.json", () => {
    for (const col of getCollections()) {
      for (const proj of col.projects) {
        for (const entry of proj.entries) {
          if (entry.kind !== "turbomedia" || !entry.src.startsWith("/")) continue;
          expect(existsSync(join(process.cwd(), "public", ...entry.src.split("/").filter(Boolean)))).toBe(true);
        }
      }
    }
  });

  it("getCollections returns all collections", () => {
    const collections = getCollections();
    expect(collections.length).toBeGreaterThan(0);
  });

  it("getCollection returns the correct collection by slug", () => {
    const col = getCollection("norush");
    expect(col).not.toBeNull();
    expect(col?.slug).toBe("norush");
  });

  it("getCollection returns null for unknown slug", () => {
    expect(getCollection("does-not-exist")).toBeNull();
  });

  it("getProject returns the correct project", () => {
    const project = getProject("norush", "when-i-get-free");
    expect(project).not.toBeNull();
    expect(project?.slug).toBe("when-i-get-free");
  });

  it("getProject returns null for unknown project", () => {
    expect(getProject("norush", "nonexistent")).toBeNull();
  });

  it("each collection has required fields", () => {
    for (const col of getCollections()) {
      expect(col).toHaveProperty("id");
      expect(col).toHaveProperty("slug");
      expect(col).toHaveProperty("title");
      expect(col).toHaveProperty("projects");
      expect(Array.isArray(col.projects)).toBe(true);
    }
  });

  it("each project has required fields", () => {
    for (const col of getCollections()) {
      for (const proj of col.projects) {
        expect(proj).toHaveProperty("id");
        expect(proj).toHaveProperty("slug");
        expect(proj).toHaveProperty("title");
        expect(proj).toHaveProperty("entries");
        expect(Array.isArray(proj.entries)).toBe(true);
      }
    }
  });

  it("every entry carries a known leaf kind and its payload", () => {
    const kinds = ["html", "text", "image", "audio", "pdf", "chapter", "link", "video", "turbomedia"];
    for (const col of getCollections()) {
      for (const proj of col.projects) {
        for (const entry of proj.entries) {
          expect(kinds).toContain(entry.kind);
          if (entry.kind === "html") {
            expect(["inline", "asset", "reference"]).toContain(entry.source);
            if (entry.source === "inline") expect(typeof entry.html).toBe("string");
            if (entry.source === "asset") expect(typeof entry.file).toBe("string");
            if (entry.source === "reference") expect(typeof entry.url).toBe("string");
          }
          if (entry.kind === "text") expect(typeof entry.text).toBe("string");
          if (entry.kind === "image") expect(Array.isArray(entry.images)).toBe(true);
          if (entry.kind === "audio") {
            expect(["embed", "tracks"]).toContain(entry.source);
            if (entry.source === "embed") expect(typeof entry.embed).toBe("string");
            if (entry.source === "tracks") expect(Array.isArray(entry.tracks)).toBe(true);
          }
          if (entry.kind === "pdf") expect(typeof entry.file).toBe("string");
          if (entry.kind === "chapter") expect(Array.isArray(entry.pages)).toBe(true);
          if (entry.kind === "link") expect(typeof entry.url).toBe("string");
          if (entry.kind === "video") expect(Boolean(entry.src || entry.embed)).toBe(true);
          if (entry.kind === "turbomedia") expect(typeof entry.src).toBe("string");
        }
      }
    }
  });

  it("entry slugs are unique within a project", () => {
    for (const col of getCollections()) {
      for (const proj of col.projects) {
        const slugs = proj.entries.map((e) => e.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
      }
    }
  });

  it("getEntry resolves a leaf and returns null for an unknown one", () => {
    expect(getEntry("norush", "when-i-get-free", "scenario")?.kind).toBe("html");
    expect(getEntry("norush", "when-i-get-free", "nope")).toBeNull();
    expect(getEntry("nope", "when-i-get-free", "scenario")).toBeNull();
  });

  it("the README example (assets/exemple-turbomedia) turns its sequences into chapters", () => {
    const project = getProject("assets", "exemple-turbomedia");
    expect(project).not.toBeNull();
    expect(project?.format).toBe("series");
    expect(project?.thumbnail).toBe("/catalogs/assets/projects/exemple-turbomedia/assets/logo.svg");

    const chapters = project?.entries ?? [];
    expect(chapters.map((e) => [e.slug, e.title])).toEqual([
      ["titre", "Titre"],
      ["logo", "Logo"],
    ]);
    const first = getEntry("assets", "exemple-turbomedia", "titre");
    expect(first?.kind).toBe("turbomedia");
    if (first?.kind !== "turbomedia") return;
    expect(first.src).toBe("/catalogs/assets/projects/exemple-turbomedia/sequence.json");
    expect(first.sequence).toBe(0);
    expect(first.unit).toBe("Chapitre 01");
  });
});
