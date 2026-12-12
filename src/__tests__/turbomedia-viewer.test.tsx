import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TurboMediaViewer } from "@/components/ui/TurboMediaViewer";
import { onlySequences, playerOptions, singleSequence, THEME_EVENT } from "@/lib/turbomedia";
import type { TurboMediaEntry } from "@/types";

const PROJECT = JSON.parse(readFileSync(join(__dirname, "fixtures/turbomedia/sequence.json"), "utf8"));

describe("préparation de la lecture", () => {
  it("singleSequence garde le projet entier sauf ses séquences", () => {
    const one = singleSequence(PROJECT, 1);
    expect(one.sequences.map((s: { name: string }) => s.name)).toEqual(["Logo"]);
    expect(one.assets).toBe(PROJECT.assets);
    expect(singleSequence(PROJECT, 9)).toBe(PROJECT);
  });

  it("onlySequences ne garde que les séquences publiées", () => {
    expect(onlySequences(PROJECT, ["seq-logo"]).sequences).toHaveLength(1);
    expect(onlySequences(PROJECT, ["seq-title", "seq-logo"])).toBe(PROJECT);
    expect(onlySequences(PROJECT, undefined)).toBe(PROJECT);
  });

  it("playerOptions : pas à pas avec écran de lecture par défaut, réglages du catalogue, thème du site", () => {
    expect(playerOptions({}, "dark")).toEqual({ mode: "step", startOverlay: true, theme: "dark" });
    expect(playerOptions({ player: { mode: "continuous", startOverlay: false } }, "light")).toEqual({
      mode: "continuous",
      startOverlay: false,
      theme: "light",
    });
  });
});

describe("TurboMediaViewer", () => {
  const player = {
    state: { sequenceIndex: 0, sequenceCount: 2, playing: false },
    listeners: new Map<string, (state: unknown) => void>(),
    on: vi.fn((event: string, listener: (state: unknown) => void) => {
      player.listeners.set(event, listener);
      return () => player.listeners.delete(event);
    }),
    play: vi.fn(),
    pause: vi.fn(),
    goToSequence: vi.fn(),
    setTheme: vi.fn(),
    destroy: vi.fn(),
  };
  const mount = vi.fn(async () => player);

  beforeEach(() => {
    vi.clearAllMocks();
    window.TurboMedia = { mount };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => PROJECT })));
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.TurboMedia;
  });

  const chapter: TurboMediaEntry = {
    id: "c2",
    slug: "logo",
    kind: "turbomedia",
    title: "Logo",
    src: "/catalogs/norush/projects/demo/sequence.json",
    sequence: 1,
    stage: { width: 1280, height: 720 },
    player: { mode: "continuous" },
  };

  it("un chapitre : monte le lecteur sur sa seule séquence, assets résolus depuis le sequence.json", async () => {
    render(<TurboMediaViewer entry={chapter} />);
    await waitFor(() => expect(mount).toHaveBeenCalledTimes(1));
    const [host, source, options] = mount.mock.calls[0] as unknown as [HTMLElement, typeof PROJECT, Record<string, unknown>];
    expect(host).toHaveClass("turbomedia__host");
    expect(source.sequences.map((s: { id: string }) => s.id)).toEqual(["seq-logo"]);
    expect(options).toMatchObject({
      mode: "continuous",
      startOverlay: true,
      theme: "dark",
      baseUrl: "http://localhost:3000/catalogs/norush/projects/demo/sequence.json",
    });
    expect(fetch).toHaveBeenCalledWith("http://localhost:3000/catalogs/norush/projects/demo/sequence.json");
  });

  it("suit le thème du site et libère le lecteur au démontage", async () => {
    const { unmount } = render(<TurboMediaViewer entry={chapter} />);
    await waitFor(() => expect(screen.queryByText("Chargement du lecteur…")).not.toBeInTheDocument());
    act(() => {
      document.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: "light" }));
    });
    expect(player.setTheme).toHaveBeenCalledWith("light");
    unmount();
    expect(player.destroy).toHaveBeenCalled();
  });

  it("un one-shot : sommaire des séquences, un clic y conduit et lance la lecture", async () => {
    const user = userEvent.setup();
    const oneshot: TurboMediaEntry = {
      id: "o",
      slug: "lecture",
      kind: "turbomedia",
      title: "Démo",
      src: "/catalogs/norush/projects/demo/sequence.json",
      sequences: [
        { index: 0, id: "seq-title", name: "Titre", duration: 4000 },
        { index: 1, id: "seq-logo", name: "Logo", duration: 5000 },
      ],
    };
    render(<TurboMediaViewer entry={oneshot} />);
    const button = await screen.findByRole("button", { name: /Logo/ });
    await waitFor(() => expect(button).toBeEnabled());
    expect((mount.mock.calls[0] as unknown[])[1]).toBe(PROJECT);
    await user.click(button);
    expect(player.goToSequence).toHaveBeenCalledWith(1);
    expect(player.play).toHaveBeenCalled();
    act(() => player.listeners.get("sequencechange")?.({ sequenceIndex: 1 }));
    expect(button).toHaveAttribute("aria-current", "true");
  });

  it("affiche l'erreur si le projet est introuvable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
    render(<TurboMediaViewer entry={chapter} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Turbomédia introuvable (code 404).");
    expect(mount).not.toHaveBeenCalled();
  });
});
