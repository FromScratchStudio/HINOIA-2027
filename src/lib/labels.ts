import type { Entry, ProjectFormat } from "@/types";

export const KIND_LABEL: Record<Entry["kind"], string> = {
  html: "Page",
  text: "Texte",
  image: "Image",
  audio: "Playlist audio",
  pdf: "Document PDF",
  chapter: "Chapitre",
  link: "Ressource externe",
  video: "Vidéo",
  turbomedia: "Turbomédia",
};

/** Libellés courts, pour les badges de cartes. */
export const KIND_BADGE: Record<Entry["kind"], string> = {
  html: "Page",
  text: "Texte",
  image: "Image",
  audio: "Audio",
  pdf: "PDF",
  chapter: "Chapitre",
  link: "Ressource",
  video: "Vidéo",
  turbomedia: "Turbomédia",
};

export const FORMAT_LABEL: Record<ProjectFormat, string> = {
  series: "Série",
  oneshot: "One-shot",
  wall: "Mur",
  video: "Vidéo",
  mixed: "Projet",
};

/** Libellé au-dessus du titre d'une feuille : l'unité d'un turbomédia (« Chapitre 02 »), sinon sa nature. */
export function entryLabel(entry: Entry): string {
  return entry.kind === "turbomedia" && entry.unit ? entry.unit : KIND_LABEL[entry.kind];
}

/** Les feuilles qui gagnent à occuper toute la largeur (lecteurs) plutôt qu'une colonne de lecture. */
export const isWideEntry = (entry: Entry) => entry.kind === "pdf" || entry.kind === "video" || entry.kind === "turbomedia";
