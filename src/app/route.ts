import { useSyncExternalStore } from "react";
import type { LevelId } from "../generator/garden.ts";

export type Route =
  | { readonly page: "collection"; readonly chapter: number | null }
  | { readonly page: "play"; readonly id: LevelId }
  | { readonly page: "guide" };

/** Today where the phone is, as yyyy-mm-dd. */
export function today(): string {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

const isDay = (text: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

function parse(hash: string): Route {
  const [, page, detail = ""] = /^#\/([a-z-]*)\/?(.*)$/.exec(hash) ?? [];
  const number = /^\d{1,7}$/.test(detail) ? Number(detail) : 0;
  if (page === "fiore" && number > 0) return { page: "play", id: number };
  if (page === "giorno")
    return { page: "play", id: isDay(detail) ? detail : today() };
  if (page === "capitolo" && number > 0)
    return { page: "collection", chapter: number - 1 };
  if (page === "come-si-gioca") return { page: "guide" };
  return { page: "collection", chapter: null };
}

/** Links: they are in Italian because people see them and send them. */
export const to = {
  collection: "#/",
  chapter: (chapter: number): string => `#/capitolo/${chapter + 1}`,
  level: (id: LevelId): string =>
    typeof id === "number" ? `#/fiore/${id}` : `#/giorno/${id}`,
  today: "#/giorno",
  guide: "#/come-si-gioca",
};

let hash = location.hash;
let route = parse(hash);

/** Up to the collection; `false` if that is where we are. */
export function goBack(): boolean {
  if (parse(location.hash).page === "collection") return false;
  location.hash = to.collection;
  return true;
}

export const useRoute = (): Route =>
  useSyncExternalStore(
    (listener) => {
      addEventListener("hashchange", listener);
      return () => removeEventListener("hashchange", listener);
    },
    () => {
      if (hash !== location.hash) {
        hash = location.hash;
        route = parse(hash);
      }
      return route;
    },
  );
