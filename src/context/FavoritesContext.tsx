"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useAuth } from "@/src/context/AuthContext";
import { track } from "@/src/lib/shared";

const KEY = "ll_favorites";
/** Before Lookbooks existed this browser key held the favourites; it is read once and then left alone. */
const LEGACY_KEY = "ll_lookbook";
const MAX = 100;

type Favorites = {
  /** null while loading. */
  ids: string[] | null;
  has: (id: string) => boolean;
  toggle: (id: string) => Promise<void>;
  add: (ids: string[]) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
};

const Context = createContext<Favorites | null>(null);

const readLocal = (): string[] => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v)).slice(0, MAX) : [];
  } catch {
    return [];
  }
};
const writeLocal = (ids: string[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {}
};

const save = (id: string, method: "post" | "delete") => axios({ url: `/api/gallery/${id}/favorite`, method });

/** Favourites for signed-in customers, this browser's storage for everyone else. Independent of Lookbooks. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  // The context lives in a .jsx file, so its shape is declared here.
  const { isLoggedIn, isLoading } = useAuth() as unknown as { isLoggedIn: boolean; isLoading: boolean };
  const [ids, setIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (isLoading) return;
    let current = true;
    if (!isLoggedIn) {
      setIds(readLocal());
      const sync = (e: StorageEvent) => e.key === KEY && setIds(readLocal());
      window.addEventListener("storage", sync);
      return () => window.removeEventListener("storage", sync);
    }
    setIds(null);
    (async () => {
      try {
        const { data } = await axios.get("/api/gallery/favorites");
        let saved: string[] = data.data;
        // Looks saved before signing in join the account.
        const local = readLocal().filter((id) => !saved.includes(id));
        await Promise.allSettled(local.map((id) => save(id, "post")));
        localStorage.removeItem(KEY);
        localStorage.removeItem(LEGACY_KEY);
        saved = [...saved, ...local];
        if (current) setIds(saved);
      } catch {
        if (current) setIds([]);
      }
    })();
    return () => {
      current = false;
    };
  }, [isLoggedIn, isLoading]);

  const change = useCallback(
    async (targets: string[], adding: boolean) => {
      const list = ids ?? [];
      const affected = targets.filter((id) => list.includes(id) !== adding);
      if (!affected.length) return;
      if (adding && list.length + affected.length > MAX && !isLoggedIn) {
        toast.info(`Favourites hold up to ${MAX} looks`);
        return;
      }
      try {
        if (isLoggedIn) await Promise.all(affected.map((id) => save(id, adding ? "post" : "delete")));
      } catch (error) {
        // A 401 is announced by the auth context.
        if (!axios.isAxiosError(error) || error.response?.status !== 401) toast.error("Failed to update favourite");
        return;
      }
      const apply = (current: string[]) =>
        adding ? [...current, ...affected.filter((id) => !current.includes(id))] : current.filter((id) => !affected.includes(id));
      setIds((current) => apply(current ?? []));
      if (!isLoggedIn) writeLocal(apply(readLocal()));
      if (adding) affected.slice(0, 5).forEach((id) => track("favorite", id));
      toast.success(adding ? "Added to Favourites" : "Removed from Favourites", { toastId: "favorites" });
    },
    [ids, isLoggedIn],
  );

  const value: Favorites = {
    ids,
    has: (id) => ids?.includes(id) ?? false,
    toggle: (id) => change([id], !ids?.includes(id)),
    add: (targets) => change(targets, true),
    remove: (targets) => change(targets, false),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useFavorites() {
  const context = useContext(Context);
  if (!context) throw new Error("useFavorites must be used within FavoritesProvider");
  return context;
}
