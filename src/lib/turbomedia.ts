// Côté navigateur : chargement du lecteur turbomédia partagé et préparation de ce qu'il lit.
//
// Le lecteur est le script autonome de TurboMédia Studio (`public/vendor/turbomedia-player.js`, global
// `window.TurboMedia`). Il est chargé à la première feuille turbomédia ouverte, une seule fois pour tout le site.
import { withBasePath } from "@/lib/base-path";
import type { TurboMediaEntry } from "@/types";

export const TURBOMEDIA_PLAYER_PATH = "/vendor/turbomedia-player.js";

export type TurboMediaTheme = "dark" | "light";

export interface TurboMediaPlayerState {
  sequenceIndex: number;
  sequenceCount: number;
  playing: boolean;
}

/** La part de l'API de `TurboMediaPlayer` (packages/player du studio) dont le site se sert. */
export interface TurboMediaPlayer {
  readonly state: TurboMediaPlayerState;
  on(event: "play" | "pause" | "sequencechange" | "end", listener: (state: TurboMediaPlayerState) => void): () => void;
  play(): void;
  pause(): void;
  goToSequence(index: number, time?: number): void;
  setTheme(theme: TurboMediaTheme): void;
  destroy(): void;
}

export interface TurboMediaGlobal {
  mount(target: HTMLElement, source: string | unknown, options?: Record<string, unknown>): Promise<TurboMediaPlayer>;
}

declare global {
  interface Window {
    TurboMedia?: TurboMediaGlobal;
  }
}

let pending: Promise<TurboMediaGlobal> | null = null;

/** Charge (une fois) le lecteur partagé. Un échec n'est pas mémorisé : la feuille suivante réessaie. */
export function loadTurboMediaPlayer(): Promise<TurboMediaGlobal> {
  if (window.TurboMedia) return Promise.resolve(window.TurboMedia);
  pending ??= new Promise<TurboMediaGlobal>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = withBasePath(TURBOMEDIA_PLAYER_PATH);
    script.async = true;
    script.onload = () => {
      if (window.TurboMedia) resolve(window.TurboMedia);
      else fail();
    };
    const fail = () => {
      script.remove();
      pending = null;
      reject(new Error("Le lecteur turbomédia n’a pas pu être chargé."));
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return pending;
}

/** Thème du site (sombre par défaut), que le lecteur reprend pour ses bandes et ses contrôles. */
export function siteTheme(): TurboMediaTheme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/** Évènement émis par le bouton de thème du site ; `detail` : le nouveau thème. */
export const THEME_EVENT = "hinoia-theme";

/** URL absolue du `sequence.json` : le lecteur résout les assets du projet à partir d'elle. */
export function sequenceUrl(entry: Pick<TurboMediaEntry, "src">, base: string): string {
  return new URL(withBasePath(entry.src), base).href;
}

/** Options du lecteur : pas à pas avec écran « lecture » par défaut, puis les réglages du catalogue. */
export function playerOptions(entry: Pick<TurboMediaEntry, "player">, theme: TurboMediaTheme): Record<string, unknown> {
  return { mode: "step", startOverlay: true, ...entry.player, theme };
}

/**
 * Projet réduit à une seule séquence : un chapitre ou un épisode se lit seul, sans enchaîner sur le
 * suivant (la navigation du site s'en charge). Le reste du projet (assets, polices, écran de chargement)
 * est conservé. Si l'index n'existe pas, le projet est rendu tel quel.
 */
export function singleSequence<T>(project: T, index: number): T {
  const sequences = (project as { sequences?: unknown[] })?.sequences;
  if (!Array.isArray(sequences) || !sequences[index]) return project;
  return { ...project, sequences: [sequences[index]] };
}

/**
 * Projet réduit aux séquences publiées (`ids`, dans l'ordre du projet) : une séquence masquée dans le
 * catalogue ne se lit pas non plus dans un one-shot. Sans `ids`, ou si aucune ne correspond, le projet
 * est rendu tel quel.
 */
export function onlySequences<T>(project: T, ids: readonly string[] | undefined): T {
  const sequences = (project as { sequences?: { id?: unknown }[] })?.sequences;
  if (!ids || !Array.isArray(sequences)) return project;
  const wanted = new Set(ids);
  const kept = sequences.filter((s) => wanted.has(String(s?.id)));
  if (kept.length === 0 || kept.length === sequences.length) return project;
  return { ...project, sequences: kept };
}
