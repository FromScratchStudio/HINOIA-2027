"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatDuration } from "@/lib/catalog";
import {
  THEME_EVENT,
  loadTurboMediaPlayer,
  playerOptions,
  onlySequences,
  sequenceUrl,
  singleSequence,
  siteTheme,
  type TurboMediaPlayer,
  type TurboMediaTheme,
} from "@/lib/turbomedia";
import type { TurboMediaEntry } from "@/types";

interface TurboMediaViewerProps {
  entry: TurboMediaEntry;
}

/**
 * Lecteur d'un projet exporté par TurboMédia Studio.
 *   · chapitre / épisode (`entry.sequence`) : la seule séquence concernée, extraite du projet ;
 *   · one-shot : tout le projet, avec son sommaire de séquences.
 *
 * Le lecteur suit le thème du site, et se met en pause quand sa couche passe sous une autre
 * (le site empile les couches : celle du dessous reste montée).
 */
export function TurboMediaViewer({ entry }: TurboMediaViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<TurboMediaPlayer | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const { src, sequence, player: settings } = entry;
  // Clé stable (chaîne) des séquences publiées d'un one-shot, pour ne remonter le lecteur qu'à bon escient.
  const sequenceKey = entry.sequences?.map((s) => s.id).join("\n");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    const sequenceIds = sequenceKey === undefined ? undefined : sequenceKey.split("\n");
    const cleanups: (() => void)[] = [];
    setStatus("loading");
    setError(null);

    (async () => {
      const TurboMedia = await loadTurboMediaPlayer();
      const url = sequenceUrl({ src }, document.baseURI);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Turbomédia introuvable (code ${response.status}).`);
      const project: unknown = await response.json();
      // Chapitre / épisode : sa seule séquence. One-shot : les séquences publiées, dans l'ordre.
      const source = sequence !== undefined ? singleSequence(project, sequence) : onlySequences(project, sequenceIds);
      // Les données sont passées au lecteur : `baseUrl` lui fait résoudre les assets depuis le sequence.json.
      const options = { ...playerOptions({ player: settings }, siteTheme()), baseUrl: url };
      if (cancelled) return;
      const player = await TurboMedia.mount(host, source, options);
      if (cancelled) {
        player.destroy();
        return;
      }
      playerRef.current = player;
      setStatus("ready");
      cleanups.push(player.on("sequencechange", (state) => setCurrent(state.sequenceIndex)));
    })().catch((reason: unknown) => {
      if (cancelled) return;
      setStatus("error");
      setError(reason instanceof Error ? reason.message : "Lecture impossible.");
    });

    // Le bouton de thème du site habille aussi le lecteur.
    const onTheme = (event: Event) => {
      const theme = (event as CustomEvent<TurboMediaTheme>).detail;
      if (theme === "light" || theme === "dark") playerRef.current?.setTheme(theme);
    };
    document.addEventListener(THEME_EVENT, onTheme);
    cleanups.push(() => document.removeEventListener(THEME_EVENT, onTheme));

    // Couche recouverte (feuille ouverte par-dessus, retour arrière) : la lecture s'interrompt.
    const layer = host.closest<HTMLElement>("[data-layer]");
    if (layer) {
      const observer = new MutationObserver(() => {
        if (layer.dataset.state !== "top") playerRef.current?.pause();
      });
      observer.observe(layer, { attributes: true, attributeFilter: ["data-state"] });
      cleanups.push(() => observer.disconnect());
    }

    return () => {
      cancelled = true;
      for (const cleanup of cleanups) cleanup();
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [src, sequence, settings, sequenceKey]);

  const ratio = entry.stage ? `${entry.stage.width} / ${entry.stage.height}` : "16 / 9";
  const sequences = sequence === undefined && entry.sequences && entry.sequences.length > 1 ? entry.sequences : [];

  /** `position` : rang dans le projet monté (les séquences non publiées n'y figurent pas). */
  const goTo = (position: number) => {
    const player = playerRef.current;
    if (!player) return;
    player.goToSequence(position);
    player.play(); // un clic du visiteur : le navigateur autorise le son
    hostRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="turbomedia">
      <div className="turbomedia__stage" style={{ "--turbomedia-ratio": ratio } as CSSProperties} data-status={status}>
        <div ref={hostRef} className="turbomedia__host" aria-label={`Lecteur — ${entry.title}`} />
        {status === "loading" && <p className="turbomedia__state" role="status">Chargement du lecteur…</p>}
        {status === "error" && (
          <p className="turbomedia__state turbomedia__state--error" role="alert">
            {error}
          </p>
        )}
      </div>
      {sequences.length > 0 && (
        <ol className="turbomedia__sequences" aria-label="Séquences">
          {sequences.map((item, position) => (
            <li key={item.id}>
              <button
                type="button"
                className="chapter-row"
                onClick={() => goTo(position)}
                disabled={status !== "ready"}
                aria-current={status === "ready" && current === position ? "true" : undefined}
              >
                <span className="chapter-row__number">{String(position + 1).padStart(2, "0")}</span>
                <span className="chapter-row__body">
                  <span className="chapter-row__title">{item.name}</span>
                </span>
                <span className="chapter-row__description">{formatDuration(item.duration)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
