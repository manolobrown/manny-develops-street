"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

/*
 * Client state for one shared gallery: favorites (counts, this visitor's
 * hearts, names when the gallery shows them) and the visitor's name.
 * The server renders the initial state; hearts update optimistically.
 */

export type Favorite = { count: number; mine: boolean; names?: string[] };
export type Favorites = Record<string, Favorite>;

type Ctx = {
  slug: string;
  showNames: boolean;
  allowDownloads: boolean;
  favorites: Favorites;
  visitorName: string | null;
  toggleFavorite: (photoId: string) => Promise<void>;
  saveName: (name: string | null) => Promise<void>;
  /** Ask for a name once, after a first heart or comment, unless dismissed. */
  maybeAskName: () => void;
  /** Opens the name prompt; `onSaved` runs once if the visitor saves a name (not if they dismiss it). */
  openNamePrompt: (onSaved?: () => void) => void;
  namePromptOpen: boolean;
  closeNamePrompt: (dismiss: boolean) => void;
  /** All photos, or only this visitor's favorites (toolbar and grid share it). */
  filter: "all" | "mine";
  setFilter: (f: "all" | "mine") => void;
};

const GalleryContext = createContext<Ctx | null>(null);

export function useGallery(): Ctx {
  const ctx = useContext(GalleryContext);
  if (!ctx) throw new Error("useGallery must be used inside <GalleryStateProvider>");
  return ctx;
}

const dismissKey = (slug: string) => `gallery-name-dismissed:${slug}`;

export function GalleryStateProvider({
  slug,
  showNames,
  allowDownloads,
  initialFavorites,
  initialName,
  children,
}: {
  slug: string;
  showNames: boolean;
  allowDownloads: boolean;
  initialFavorites: Favorites;
  initialName: string | null;
  children: ReactNode;
}) {
  const [favorites, setFavorites] = useState(initialFavorites);
  const [visitorName, setVisitorName] = useState(initialName);
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const afterNameSaved = useRef<(() => void) | null>(null);

  const toggleFavorite = useCallback(
    async (photoId: string) => {
      const before = favorites[photoId] ?? { count: 0, mine: false };
      const on = !before.mine;
      const me = visitorName || "Someone";
      // Optimistic: flip the heart and adjust count and names now.
      setFavorites((f) => ({
        ...f,
        [photoId]: {
          count: Math.max(0, before.count + (on ? 1 : -1)),
          mine: on,
          names: before.names && (on ? [...before.names, me] : removeOnce(before.names, me)),
        },
      }));
      try {
        const res = await fetch(`/api/g/${slug}/photos/${photoId}/favorite`, { method: on ? "PUT" : "DELETE" });
        if (!res.ok) throw new Error(String(res.status));
        const { count } = (await res.json()) as { count: number };
        setFavorites((f) => ({ ...f, [photoId]: { ...f[photoId], count } }));
      } catch {
        setFavorites((f) => ({ ...f, [photoId]: before }));
      }
    },
    [favorites, slug, visitorName],
  );

  const saveName = useCallback(
    async (name: string | null) => {
      const res = await fetch(`/api/g/${slug}/visitor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name?.trim() || null }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const saved = ((await res.json()) as { name: string | null }).name;
      const old = visitorName || "Someone";
      setVisitorName(saved);
      // Re-label this visitor's hearts in the names lists.
      setFavorites((f) =>
        Object.fromEntries(
          Object.entries(f).map(([id, fav]) => [
            id,
            fav.mine && fav.names ? { ...fav, names: [...removeOnce(fav.names, old), saved || "Someone"] } : fav,
          ]),
        ),
      );
    },
    [slug, visitorName],
  );

  const maybeAskName = useCallback(() => {
    if (visitorName) return;
    try {
      if (window.localStorage.getItem(dismissKey(slug))) return;
    } catch {}
    setNamePromptOpen(true);
  }, [slug, visitorName]);

  const closeNamePrompt = useCallback(
    (dismiss: boolean) => {
      setNamePromptOpen(false);
      const next = afterNameSaved.current;
      afterNameSaved.current = null;
      if (!dismiss) next?.();
      if (dismiss) {
        try {
          window.localStorage.setItem(dismissKey(slug), "1");
        } catch {}
      }
    },
    [slug],
  );

  const value = useMemo<Ctx>(
    () => ({
      slug,
      showNames,
      allowDownloads,
      favorites,
      visitorName,
      toggleFavorite,
      saveName,
      maybeAskName,
      openNamePrompt: (onSaved?: () => void) => {
        afterNameSaved.current = onSaved ?? null;
        setNamePromptOpen(true);
      },
      namePromptOpen,
      closeNamePrompt,
      filter,
      setFilter,
    }),
    [
      slug,
      showNames,
      allowDownloads,
      favorites,
      visitorName,
      toggleFavorite,
      saveName,
      maybeAskName,
      namePromptOpen,
      closeNamePrompt,
      filter,
    ],
  );

  return <GalleryContext.Provider value={value}>{children}</GalleryContext.Provider>;
}

function removeOnce(list: string[], name: string): string[] {
  const i = list.indexOf(name);
  return i === -1 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
}
