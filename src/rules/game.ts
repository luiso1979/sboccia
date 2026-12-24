import {
  explore,
  leadingEnd,
  occupancy,
  sameCell,
  touching,
  walk,
} from "./table.ts";
import type {
  Board,
  Cell,
  Color,
  Move,
  Petal,
  Refusal,
  State,
  Thread,
  Wound,
} from "./types.ts";

export const start = (board: Board): State => ({
  threads: board.threads,
  spools: board.spools,
  hoop: [],
  open: board.petals.map(() => false),
});

export const turnsOn = (spool: readonly Wound[]): number =>
  spool.reduce((sum, wound) => sum + wound.length, 0);

export const seatsTaken = (state: State): number => turnsOn(state.hoop);

export const isComplete = (state: State): boolean => state.open.every(Boolean);

/** A petal can be filled only when all those it rests on are open. */
export const isReady = (petal: Petal, open: readonly boolean[]): boolean =>
  !open[petal.id] && petal.deps.every((dep) => open[dep]);

export const isColorDone = (
  board: Board,
  state: State,
  color: Color,
): boolean => board.petals.every((p) => p.color !== color || state.open[p.id]);

/** Still under its button. */
export const isHeld = (board: Board, state: State, thread: Thread): boolean =>
  thread.button !== null && !isColorDone(board, state, thread.button);

/** Winding a thread on one of the same color joins them. */
export function wind(
  spool: readonly Wound[],
  { color, length }: Wound,
): readonly Wound[] {
  const top = spool.at(-1);
  return top?.color === color
    ? [...spool.slice(0, -1), { color, length: top.length + length }]
    : [...spool, { color, length }];
}

const endCells = (thread: Thread): readonly [Cell, Cell] => [
  thread.cells[0]!,
  thread.cells[thread.cells.length - 1]!,
];

/** The shortest way to an eyelet, from an end that can go through it. */
export function wayOut(
  board: Board,
  state: State,
  thread: Thread,
  spool: number,
): Cell[] | null {
  const eyelet = board.eyelets[spool];
  if (!eyelet) return null;
  const grid = occupancy(board, state.threads);
  const ways = endCells(thread)
    .filter((_, end) => !thread.frayed[end])
    .map((cell) => explore(board, grid, cell).way([eyelet.x, 0]))
    .filter((way) => way !== null);
  return ways.sort((a, b) => a.length - b.length)[0] ?? null;
}

/** A veiled thread shows its color as soon as some eyelet is within reach. */
export const isVeiled = (board: Board, state: State, thread: Thread): boolean =>
  thread.veiled &&
  !board.eyelets.some((_, i) => wayOut(board, state, thread, i));

// The checks below look at everything but the way.

export function refusePull(
  board: Board,
  state: State,
  thread: Thread,
  spool: number,
): Refusal | null {
  const { color } = board.eyelets[spool]!;
  if (isHeld(board, state, thread)) return "held";
  if (thread.frayed.every(Boolean)) return "frayed";
  if (color !== null && color !== thread.color) return "eyelet-color";
  return turnsOn(state.spools[spool]!) + thread.cells.length > board.spoolTurns
    ? "spool-full"
    : null;
}

export function refuseGraft(
  board: Board,
  state: State,
  thread: Thread,
  into: Thread,
): Refusal | null {
  if (isHeld(board, state, thread) || isHeld(board, state, into)) return "held";
  if (thread.color !== into.color) return "other-color";
  return thread.cells.length + into.cells.length > board.spoolTurns
    ? "too-long"
    : null;
}

export function refusePour(
  board: Board,
  state: State,
  from: number,
  to: number,
): Refusal | null {
  const top = state.spools[from]?.at(-1);
  if (!top) return "empty";
  if (from === to) return "same-spool";
  return turnsOn(state.spools[to]!) + top.length > board.spoolTurns
    ? "spool-full"
    : null;
}

export function refuseRelease(
  board: Board,
  state: State,
  spool: number,
): Refusal | null {
  const [wound, ...others] = state.spools[spool]!;
  if (!wound) return "empty";
  if (others.length) return "mixed";
  return seatsTaken(state) + wound.length > board.hoopSeats
    ? "hoop-full"
    : null;
}

/** The two threads as one, or null if the way does not bring them together. */
export function tie(
  board: Board,
  state: State,
  thread: Thread,
  into: Thread,
  way: readonly Cell[],
): Thread | null {
  const knot = way[way.length - 1];
  const walked = walk(board, state.threads, thread, way.slice(0, -1));
  if (!knot || !walked || !touching(walked[walked.length - 1]!, knot))
    return null;
  const at = endCells(into).findIndex((cell) => sameCell(cell, knot));
  if (at < 0) return null;
  const lead = leadingEnd(thread, way)!;
  return {
    ...into,
    cells: [...walked, ...(at === 0 ? into.cells : [...into.cells].reverse())],
    // what is left are the two far ends
    frayed: [thread.frayed[1 - lead]!, into.frayed[1 - at]!],
    veiled: false,
  };
}

export function isLegal(board: Board, state: State, move: Move): boolean {
  const find = (id: number): Thread | undefined =>
    state.threads.find((t) => t.id === id);
  switch (move.type) {
    case "pull": {
      const thread = find(move.thread);
      const eyelet = board.eyelets[move.spool];
      if (!thread || !eyelet) return false;
      const lead = leadingEnd(thread, move.way);
      const last = move.way[move.way.length - 1];
      return (
        !refusePull(board, state, thread, move.spool) &&
        lead !== null &&
        !thread.frayed[lead] &&
        !!last &&
        sameCell(last, [eyelet.x, 0]) &&
        !!walk(board, state.threads, thread, move.way)
      );
    }
    case "slide": {
      const thread = find(move.thread);
      return (
        !!thread &&
        !isHeld(board, state, thread) &&
        move.way.length > 1 &&
        !!walk(board, state.threads, thread, move.way)
      );
    }
    case "graft": {
      const thread = find(move.thread);
      const into = find(move.into);
      return (
        !!thread &&
        !!into &&
        thread !== into &&
        !refuseGraft(board, state, thread, into) &&
        !!tie(board, state, thread, into, move.way)
      );
    }
    case "pour":
      return (
        move.from in state.spools &&
        move.to in state.spools &&
        !refusePour(board, state, move.from, move.to)
      );
    case "release":
      return (
        move.spool in state.spools && !refuseRelease(board, state, move.spool)
      );
  }
}

/**
 * The hoop fills the petals. Ids grow outwards and a petal rests only on lower
 * ids, so one pass from the heart is the whole cascade.
 */
export function bloom(
  petals: readonly Petal[],
  hoop: readonly Wound[],
  open: readonly boolean[],
): { hoop: Wound[]; open: boolean[]; opened: number[] } {
  const left = hoop.map((wound) => ({ ...wound }));
  const now = [...open];
  const opened: number[] = [];
  for (const petal of petals) {
    const wound = left.find((w) => w.color === petal.color && w.length > 0);
    if (!wound || !isReady(petal, now)) continue;
    now[petal.id] = true;
    wound.length--;
    opened.push(petal.id);
  }
  return { hoop: left.filter((w) => w.length > 0), open: now, opened };
}

export interface Outcome {
  readonly state: State;
  /** Petals opened by the move, in the order they open. */
  readonly opened: readonly number[];
}

/** Applies a legal move. */
export function play(board: Board, state: State, move: Move): Outcome {
  const find = (id: number): Thread => state.threads.find((t) => t.id === id)!;
  const still = (next: Partial<State>): Outcome => ({
    state: { ...state, ...next },
    opened: [],
  });
  const spools = [...state.spools];
  switch (move.type) {
    case "pull": {
      const thread = find(move.thread);
      spools[move.spool] = wind(spools[move.spool]!, {
        color: thread.color,
        length: thread.cells.length,
      });
      return still({
        spools,
        threads: state.threads.filter((t) => t !== thread),
      });
    }
    case "slide": {
      const thread = find(move.thread);
      const walked = walk(board, state.threads, thread, move.way)!;
      const cells =
        leadingEnd(thread, move.way) === 1 ? walked : walked.reverse();
      return still({
        threads: state.threads.map((t) => (t === thread ? { ...t, cells } : t)),
      });
    }
    case "graft": {
      const thread = find(move.thread);
      const into = find(move.into);
      const one = tie(board, state, thread, into, move.way)!;
      return still({
        threads: state.threads
          .filter((t) => t !== thread)
          .map((t) => (t === into ? one : t)),
      });
    }
    case "pour": {
      const source = spools[move.from]!;
      spools[move.to] = wind(spools[move.to]!, source.at(-1)!);
      spools[move.from] = source.slice(0, -1);
      return still({ spools });
    }
    case "release": {
      const wound = spools[move.spool]![0]!;
      spools[move.spool] = [];
      const joined = state.hoop.some((w) => w.color === wound.color)
        ? state.hoop.map((w) =>
            w.color === wound.color
              ? { color: w.color, length: w.length + wound.length }
              : w,
          )
        : [...state.hoop, wound];
      const { hoop, open, opened } = bloom(board.petals, joined, state.open);
      return { state: { ...state, spools, hoop, open }, opened };
    }
  }
}

/**
 * True when only stepping back helps: nothing can be released, moved between
 * spools or wound. Threads that are merely blocked by others do not count, as
 * they can still be slid around.
 */
export function isStuck(board: Board, state: State): boolean {
  if (isComplete(state)) return false;
  return !state.spools.some(
    (spool, i) =>
      !refuseRelease(board, state, i) ||
      (board.eyelets.length > 0 &&
        state.threads.some((t) => !refusePull(board, state, t, i))) ||
      state.spools.some(
        (other, j) =>
          !refusePour(board, state, i, j) &&
          // a lone thread on an empty spool changes only its eyelet
          !(spool.length === 1 && !other.length && !state.threads.length),
      ),
  );
}
