import { useSyncExternalStore } from "react";
import { EDITION, isSameSince, type LevelId } from "../generator/garden.ts";
import type { Find } from "../generator/level.ts";
import type { Move } from "../rules/types.ts";
import { carried, carry } from "./carried.ts";

/** What stays on the phone. */
export interface Save {
  readonly edition: number;
  /** Fewest moves, by level done. */
  readonly done: Readonly<Record<number, number>>;
  /** The same for the flowers of the day. */
  readonly days: Readonly<Record<string, number>>;
  /** Levels already made, so as not to look for them again; newest last. */
  readonly finds: readonly (Find & { readonly id: LevelId })[];
  /** The game left halfway. */
  readonly game: {
    readonly id: LevelId;
    readonly moves: readonly Move[];
  } | null;
  readonly sound: boolean;
  /** The advice to add the app to the home screen has been read. */
  readonly advised: boolean;
}

const KEY = "sboccia";
/** Levels kept ready: more than a chapter. */
const FINDS = 40;

const BLANK: Save = {
  edition: EDITION,
  done: {},
  days: {},
  finds: [],
  game: null,
  sound: true,
  advised: false,
};

function read(): Save | null {
  try {
    const stored = JSON.parse(
      localStorage.getItem(KEY) ?? "null",
    ) as Partial<Save> | null;
    if (!stored || typeof stored !== "object") return null;
    const save = { ...BLANK, ...stored };
    if (!Array.isArray(save.finds)) return { ...save, finds: [] };
    // the flowers done stay done, even where the boards are others
    const isSame = ({ id }: { id: LevelId }): boolean =>
      isSameSince(save.edition, id);
    return {
      ...save,
      edition: EDITION,
      finds: save.finds.filter(isSame),
      game: save.game && isSame(save.game) ? save.game : null,
    };
  } catch {
    return null;
  }
}

const found = read();
let current = found ?? BLANK;
const listeners = new Set<() => void>();

export const getSave = (): Save => current;

export function update(change: (save: Save) => Partial<Save>): void {
  current = { ...current, ...change(current) };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // no storage: the game goes on, it just will not be remembered
  }
  for (const listener of listeners) listener();
}

// another tab has played
addEventListener("storage", (event) => {
  if (event.key !== KEY) return;
  current = read() ?? BLANK;
  for (const listener of listeners) listener();
});

// the first time on the home screen, the flowers done in Safari
const garden = found ? null : carried();
if (garden) update(() => garden);
// Safari keeps the cookie for a week from the last time it was written
carry(current);

export const useSave = (): Save =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getSave);

export const findOf = ({ finds }: Save, id: LevelId): Find | undefined =>
  finds.find((find) => find.id === id);

export function keepFind(id: LevelId, { attempt, par }: Find): void {
  update(({ finds }) => ({
    finds: [
      ...finds.filter((find) => find.id !== id),
      { id, attempt, par },
    ].slice(-FINDS),
  }));
}

export function keepGame(id: LevelId, moves: readonly Move[]): void {
  update(() => ({ game: { id, moves } }));
}

export function finish(id: LevelId, moves: number): void {
  update(({ done, days }) => {
    const best = (known: number | undefined): number =>
      Math.min(known ?? Infinity, moves);
    return typeof id === "number"
      ? { game: null, done: { ...done, [id]: best(done[id]) } }
      : { game: null, days: { ...days, [id]: best(days[id]) } };
  });
  carry(current);
  // asks the browser not to throw the garden away
  void navigator.storage?.persist?.().catch(() => false);
}

/** The first flower still to be done. */
export function nextLevel({ done }: Save): number {
  let level = 1;
  while (level in done) level++;
  return level;
}
