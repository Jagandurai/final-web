"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useAuth } from "@/src/context/AuthContext";
import LookbookPicker from "@/src/components/Lookbook/LookbookPicker";
import { publicUrl } from "@/src/lib/sharing";
import { track } from "@/src/lib/shared";

/**
 * Personal Lookbooks: named collections of gallery photograph ids, completely independent of Favourites
 * (see FavoritesContext). Signed-in customers are stored in MongoDB; guests in this browser, with a
 * server copy created only when they share (owned by a secret that stays in this browser).
 */

const KEY = "ll_lookbooks_v1";
export const MAX_BOOKS = 50;
export const MAX_PHOTOS = 500;

export type Lookbook = {
  id: string;
  name: string;
  description: string;
  imageIds: string[];
  coverId: string | null;
  shareEnabled: boolean;
  token?: string;
  createdAt: string;
  updatedAt: string;
  /** Guests only: the server copy and the secret that owns it. */
  serverId?: string;
  secret?: string;
};

export type Draft = { name: string; description?: string };

type Api = {
  /** null while loading. */
  books: Lookbook[] | null;
  guest: boolean;
  get: (id: string) => Lookbook | undefined;
  /** Lookbooks that contain this photograph. */
  containing: (imageId: string) => Lookbook[];
  has: (imageId: string) => boolean;
  create: (draft: Draft, imageIds?: string[]) => Promise<Lookbook | null>;
  update: (id: string, patch: Partial<Pick<Lookbook, "name" | "description" | "imageIds" | "coverId">>) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  duplicate: (id: string) => Promise<Lookbook | null>;
  /** Applies a confirmed selection: add to the first list, remove from the second. Nothing else changes. */
  apply: (imageIds: string[], add: string[], remove: string[]) => Promise<boolean>;
  /** The public link, switching sharing on if needed. The address of an existing link never changes. */
  link: (id: string) => Promise<{ url: string; token: string }>;
  revoke: (id: string) => Promise<boolean>;
  /** Opens the "Add to Lookbook" dialog for these photographs. */
  pick: (imageIds: string[], previews?: string[]) => void;
};

const Context = createContext<Api | null>(null);

const now = () => new Date().toISOString();
const localId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const uniq = (ids: string[]) => [...new Set(ids)];
const valid = (id: unknown): id is string => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);

const readLocal = (): Lookbook[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((b) => b && typeof b.id === "string" && typeof b.name === "string")
      .map((b) => ({ ...b, description: b.description ?? "", imageIds: uniq((b.imageIds ?? []).filter(valid)), coverId: valid(b.coverId) ? b.coverId : null }));
  } catch {
    return [];
  }
};
const writeLocal = (books: Lookbook[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(books));
  } catch {}
};

const fail = (error: unknown, fallback: string) => {
  // A 401 is announced by the auth context.
  if (axios.isAxiosError(error) && error.response?.status === 401) return;
  const message = axios.isAxiosError(error) ? error.response?.data?.error : "";
  toast.error(message || fallback);
};

export function LookbookProvider({ children }: { children: ReactNode }) {
  // The context lives in a .jsx file, so its shape is declared here.
  const { isLoggedIn, isLoading } = useAuth() as unknown as { isLoggedIn: boolean; isLoading: boolean };
  const [books, setBooks] = useState<Lookbook[] | null>(null);
  const [picking, setPicking] = useState<{ ids: string[]; previews?: string[] } | null>(null);
  const booksRef = useRef<Lookbook[] | null>(null);
  booksRef.current = books;

  useEffect(() => {
    if (isLoading) return;
    let current = true;
    if (!isLoggedIn) {
      setBooks(readLocal());
      const sync = (e: StorageEvent) => e.key === KEY && setBooks(readLocal());
      window.addEventListener("storage", sync);
      return () => {
        current = false;
        window.removeEventListener("storage", sync);
      };
    }
    setBooks(null);
    (async () => {
      try {
        // Lookbooks saved before signing in join the account. Importing twice never duplicates.
        const local = readLocal();
        const { data } = local.length
          ? await axios.post("/api/lookbooks/import", {
              books: local.map((b) => ({ localId: b.id, serverId: b.serverId, secret: b.secret, name: b.name, description: b.description, imageIds: b.imageIds, coverId: b.coverId })),
            })
          : await axios.get("/api/lookbooks");
        if (local.length) localStorage.removeItem(KEY);
        if (current) setBooks(data.data);
      } catch {
        if (current) setBooks([]);
      }
    })();
    return () => {
      current = false;
    };
  }, [isLoggedIn, isLoading]);

  /** Guests: change the local list, then keep any published copy up to date. */
  const commitLocal = useCallback((next: Lookbook[]) => {
    setBooks(next);
    writeLocal(next);
  }, []);

  const publishGuest = useCallback(async (book: Lookbook): Promise<Lookbook> => {
    const { data } = await axios.post("/api/lookbooks/guest", {
      id: book.serverId, secret: book.secret, name: book.name, description: book.description, imageIds: book.imageIds, coverId: book.coverId,
    });
    return { ...book, serverId: data.data.id, token: data.data.token, secret: data.data.secret ?? book.secret, shareEnabled: true };
  }, []);

  const refreshShared = useCallback(
    (next: Lookbook[], ids: string[]) => {
      // A Lookbook the guest has already shared keeps showing their latest photographs.
      for (const book of next.filter((b) => ids.includes(b.id) && b.serverId && b.shareEnabled && b.imageIds.length)) {
        publishGuest(book).then(() => {}, () => {});
      }
    },
    [publishGuest],
  );

  const guest = !isLoggedIn;
  const list = books ?? [];

  const replace = (updated: Lookbook) => setBooks((c) => (c ?? []).map((b) => (b.id === updated.id ? updated : b)));

  const create: Api["create"] = async (draft, imageIds = []) => {
    const name = draft.name.trim().slice(0, 80);
    if (!name) return toast.info("Give your Lookbook a name"), null;
    if (list.length >= MAX_BOOKS) return toast.info(`You can keep up to ${MAX_BOOKS} Lookbooks`), null;
    const ids = uniq(imageIds).slice(0, MAX_PHOTOS);
    try {
      if (guest) {
        const book: Lookbook = { id: localId(), name, description: (draft.description ?? "").trim().slice(0, 300), imageIds: ids, coverId: null, shareEnabled: false, createdAt: now(), updatedAt: now() };
        commitLocal([book, ...list]);
        return book;
      }
      const { data } = await axios.post("/api/lookbooks", { name, description: draft.description ?? "", imageIds: ids });
      setBooks((c) => [data.data, ...(c ?? [])]);
      return data.data;
    } catch (error) {
      fail(error, "Could not create the Lookbook");
      return null;
    }
  };

  const update: Api["update"] = async (id, patch) => {
    const book = list.find((b) => b.id === id);
    if (!book) return false;
    const clean = {
      ...patch,
      ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 80) } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim().slice(0, 300) } : {}),
      ...(patch.imageIds ? { imageIds: uniq(patch.imageIds).slice(0, MAX_PHOTOS) } : {}),
    };
    if (clean.name === "") return toast.info("Give your Lookbook a name"), false;
    try {
      if (guest) {
        const merged = { ...book, ...clean, updatedAt: now() };
        if (merged.coverId && !merged.imageIds.includes(merged.coverId)) merged.coverId = null;
        const next = list.map((b) => (b.id === id ? merged : b));
        commitLocal(next);
        refreshShared(next, [id]);
        return true;
      }
      const { data } = await axios.patch(`/api/lookbooks/${id}`, clean);
      replace(data.data);
      return true;
    } catch (error) {
      fail(error, "Could not update the Lookbook");
      return false;
    }
  };

  const remove: Api["remove"] = async (id) => {
    const book = list.find((b) => b.id === id);
    if (!book) return false;
    try {
      if (guest) {
        if (book.serverId && book.secret) await axios.delete("/api/lookbooks/guest", { data: { id: book.serverId, secret: book.secret } }).catch(() => {});
        commitLocal(list.filter((b) => b.id !== id));
      } else {
        await axios.delete(`/api/lookbooks/${id}`);
        setBooks((c) => (c ?? []).filter((b) => b.id !== id));
      }
      return true;
    } catch (error) {
      fail(error, "Could not delete the Lookbook");
      return false;
    }
  };

  const duplicate: Api["duplicate"] = async (id) => {
    const book = list.find((b) => b.id === id);
    if (!book) return null;
    if (guest) return create({ name: `${book.name} (copy)`, description: book.description }, book.imageIds).then((copy) => {
      if (copy && book.coverId) update(copy.id, { coverId: book.coverId });
      return copy;
    });
    try {
      const { data } = await axios.post(`/api/lookbooks/${id}/duplicate`);
      setBooks((c) => [data.data, ...(c ?? [])]);
      return data.data;
    } catch (error) {
      fail(error, "Could not duplicate the Lookbook");
      return null;
    }
  };

  const apply: Api["apply"] = async (imageIds, add, remove) => {
    const ids = uniq(imageIds);
    try {
      if (guest) {
        const touched: string[] = [];
        const next = list.map((b) => {
          if (add.includes(b.id)) {
            const merged = uniq([...b.imageIds, ...ids]).slice(0, MAX_PHOTOS);
            if (merged.length !== b.imageIds.length) touched.push(b.id);
            return { ...b, imageIds: merged, updatedAt: now() };
          }
          if (remove.includes(b.id) && b.imageIds.some((i) => ids.includes(i))) {
            touched.push(b.id);
            const rest = b.imageIds.filter((i) => !ids.includes(i));
            return { ...b, imageIds: rest, coverId: b.coverId && rest.includes(b.coverId) ? b.coverId : null, updatedAt: now() };
          }
          return b;
        });
        commitLocal(next);
        refreshShared(next, touched);
      } else {
        const { data } = await axios.post("/api/lookbooks/membership", { imageIds: ids, add, remove });
        setBooks(data.data);
      }
      if (add.length) ids.slice(0, 5).forEach((id) => track("lookbook_add", id));
      return true;
    } catch (error) {
      fail(error, "Could not update your Lookbooks");
      return false;
    }
  };

  const link: Api["link"] = async (id) => {
    const book = (booksRef.current ?? []).find((b) => b.id === id);
    if (!book) throw new Error("Lookbook not found");
    if (!book.imageIds.length) throw new Error("Add at least one photograph before sharing");
    try {
      let shared = book;
      if (guest) {
        shared = await publishGuest(book);
        commitLocal((booksRef.current ?? []).map((b) => (b.id === id ? shared : b)));
      } else if (!book.shareEnabled) {
        shared = (await axios.put(`/api/lookbooks/${id}/share`, { enabled: true })).data.data;
        replace(shared);
      }
      return { url: publicUrl(`/collection/${shared.token}`), token: shared.token! };
    } catch (error) {
      throw new Error((axios.isAxiosError(error) && error.response?.data?.error) || (error as Error).message || "Could not create the link");
    }
  };

  const revoke: Api["revoke"] = async (id) => {
    const book = list.find((b) => b.id === id);
    if (!book) return false;
    try {
      if (guest) {
        if (book.serverId && book.secret) await axios.delete("/api/lookbooks/guest", { data: { id: book.serverId, secret: book.secret } });
        commitLocal(list.map((b) => (b.id === id ? { ...b, shareEnabled: false } : b)));
      } else {
        replace((await axios.put(`/api/lookbooks/${id}/share`, { enabled: false })).data.data);
      }
      toast.success("Link turned off. Anyone opening it will see that it is unavailable.");
      return true;
    } catch (error) {
      fail(error, "Could not turn off the link");
      return false;
    }
  };

  const value = useMemo<Api>(
    () => ({
      books, guest, get: (id) => list.find((b) => b.id === id),
      containing: (imageId) => list.filter((b) => b.imageIds.includes(imageId)),
      has: (imageId) => list.some((b) => b.imageIds.includes(imageId)),
      create, update, remove, duplicate, apply, link, revoke,
      pick: (ids, previews) => setPicking({ ids: uniq(ids), previews }),
    }),
    // The functions close over the current list, so they are rebuilt whenever it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [books, guest],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {picking && <LookbookPicker imageIds={picking.ids} previews={picking.previews} onClose={() => setPicking(null)} />}
    </Context.Provider>
  );
}

export function useLookbook() {
  const context = useContext(Context);
  if (!context) throw new Error("useLookbook must be used within LookbookProvider");
  return context;
}
