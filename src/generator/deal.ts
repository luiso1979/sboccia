import type {
  Board,
  Cell,
  Color,
  Petal,
  Thread,
  Wound,
} from "../rules/types.ts";
import { start, wayOut } from "../rules/game.ts";
import { inside, touching } from "../rules/table.ts";
import type { Dice } from "./dice.ts";
import { LONGEST } from "./flower.ts";

export const COLS = 7;
export const ROWS = 6;

/** What a level is made of, before the dice are cast. */
export interface Deal {
  readonly hoopSeats: number;
  readonly spools: number;
  /** Threads already wound. */
  readonly wound: number;
  /** One color per spool: only the order counts. */
  readonly sorted: boolean;
  /** Threads on the table; 0 = no table at all. */
  readonly loose: number;
  /** Threads with an end that does not go through an eyelet. */
  readonly frayed: number;
  /** Threads that must be tied to another to leave the table. */
  readonly knots: number;
  readonly buttons: number;
  readonly colorEyelets: number;
  readonly veils: number;
}

/** Eyelets that take any color are sewn in ivory: none can ask for it. */
const PLAIN_EYELET: Color = 3;

const COLUMNS: Readonly<Record<number, readonly number[]>> = {
  3: [1, 3, 5],
  4: [0, 2, 4, 6],
};

/** Splits the petals of each color into threads, as many as asked. */
function cutThreads(
  dice: Dice,
  petals: readonly Petal[],
  count: number,
): Wound[] | null {
  const totals = new Map<Color, number>();
  for (const { color } of petals)
    totals.set(color, (totals.get(color) ?? 0) + 1);
  const pieces: Wound[] = [];
  for (const [color, total] of [...totals].sort((a, b) => a[0] - b[0])) {
    const parts = Math.ceil(total / LONGEST);
    for (let i = 0; i < parts; i++)
      pieces.push({ color, length: Math.floor((total + i) / parts) });
  }
  if (pieces.length > count) return null;
  while (pieces.length < count) {
    const long = pieces.filter((p) => p.length >= 4);
    if (!long.length) return null;
    // the longer, the likelier
    const lots = long.flatMap((p) => Array<Wound>(p.length - 3).fill(p));
    const piece = dice.pick(lots);
    const cut = dice.int(2, piece.length - 2);
    pieces.splice(
      pieces.indexOf(piece),
      1,
      { color: piece.color, length: cut },
      { color: piece.color, length: piece.length - cut },
    );
  }
  return dice.shuffle(pieces);
}

/** Lays the threads on the table, one winding walk each. */
function layThreads(dice: Dice, pieces: readonly Wound[]): Thread[] | null {
  const taken = new Set<number>();
  const threads: Thread[] = [];
  for (const { color, length } of [...pieces].sort(
    (a, b) => b.length - a.length,
  )) {
    let cells: Cell[] | null = null;
    for (let attempt = 0; attempt < 24 && !cells; attempt++)
      cells = wander(dice, taken, length);
    if (!cells) return null;
    for (const [x, y] of cells) taken.add(y * COLS + x);
    threads.push({
      id: threads.length + 1,
      color,
      cells,
      frayed: [false, false],
      button: null,
      veiled: false,
    });
  }
  return threads;
}

function wander(
  dice: Dice,
  taken: ReadonlySet<number>,
  length: number,
): Cell[] | null {
  const free = ([x, y]: Cell): boolean =>
    inside({ cols: COLS, rows: ROWS }, [x, y]) && !taken.has(y * COLS + x);
  const cells: Cell[] = [[dice.int(0, COLS - 1), dice.int(0, ROWS - 1)]];
  if (!free(cells[0]!)) return null;
  let heading: Cell | null = null;
  while (cells.length < length) {
    const [x, y] = cells[cells.length - 1]!;
    const steps = (
      [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const
    ).filter(([dx, dy]) => {
      const cell: Cell = [x + dx, y + dy];
      // it never brushes against itself: a thread must be easy to read
      return (
        free(cell) &&
        cells.every((c, i) => i === cells.length - 1 || !touching(c, cell)) &&
        !cells.some((c) => c[0] === cell[0] && c[1] === cell[1])
      );
    });
    if (!steps.length) return null;
    const straight = steps.find(
      ([dx, dy]) => heading && dx === heading[0] && dy === heading[1],
    );
    const step: Cell =
      straight && dice.chance(0.55) ? straight : dice.pick(steps);
    cells.push([x + step[0], y + step[1]]);
    heading = step;
  }
  return cells;
}

/** Winds the threads on the spools; null when they do not fit. */
function windThreads(
  dice: Dice,
  pieces: readonly Wound[],
  count: number,
  free: number,
): Wound[][] | null {
  const spools: Wound[][] = Array.from({ length: count }, () => []);
  const usable = dice
    .shuffle(spools.map((_, i) => i))
    .slice(0, Math.max(1, count - free));
  for (const piece of pieces) {
    const fitting = usable.filter((i) => {
      const spool = spools[i]!;
      const turns = spool.reduce((sum, w) => sum + w.length, 0);
      return (
        turns + piece.length <= LONGEST && spool.at(-1)?.color !== piece.color
      );
    });
    if (!fitting.length) return null;
    // fills the emptier ones first, more or less
    const least = Math.min(...fitting.map((i) => spools[i]!.length));
    const best = fitting.filter((i) => spools[i]!.length === least);
    spools[dice.pick(dice.chance(0.7) ? best : fitting)]!.push(piece);
  }
  return spools;
}

/** Marks threads and eyelets with the obstacles of the plan. */
function hinder(dice: Dice, board: Board, plan: Deal): Board | null {
  const threads: Mutable<Thread>[] = board.threads.map((t) => ({ ...t }));
  const plain = dice.shuffle(threads);
  const take = (pick: (t: Thread) => boolean): Mutable<Thread> | null => {
    const at = plain.findIndex(pick);
    return at < 0 ? null : plain.splice(at, 1)[0]!;
  };
  for (let i = 0; i < plan.knots; i++) {
    const partner = (t: Thread): Thread | undefined =>
      plain.find(
        (o) =>
          o !== t &&
          o.color === t.color &&
          o.cells.length + t.cells.length <= LONGEST,
      );
    const thread = take((t) => !!partner(t));
    if (!thread) return null;
    thread.frayed = [true, true];
    const mate = partner(thread)!;
    take((t) => t === mate);
  }
  for (let i = 0; i < plan.frayed; i++) {
    const thread = take(() => true);
    if (!thread) return null;
    thread.frayed = dice.chance(0.5) ? [true, false] : [false, true];
  }
  if (plan.buttons) {
    // colors in the order the flower can complete them
    const lastPetal = new Map<Color, number>();
    for (const { color, id } of board.petals) lastPetal.set(color, id);
    const early = [...lastPetal]
      .sort((a, b) => a[1] - b[1])
      .map(([color]) => color)
      .slice(0, 2);
    for (let i = 0; i < plan.buttons; i++) {
      const color = dice.pick(early);
      const thread = take((t) => t.color !== color);
      if (!thread) return null;
      thread.button = color;
    }
  }
  let { eyelets } = board;
  if (plan.colorEyelets) {
    const colors = [...new Set(threads.map((t) => t.color))]
      .filter((color) => color !== PLAIN_EYELET)
      .sort();
    if (!colors.length) return null;
    const spools = dice
      .shuffle(eyelets.map((_, i) => i))
      .slice(0, plan.colorEyelets);
    eyelets = eyelets.map((e, i) =>
      spools.includes(i) ? { ...e, color: dice.pick(colors) } : e,
    );
  }
  const next: Board = { ...board, threads, eyelets };
  if (!plan.veils) return next;
  // under a veil go those that have no way out yet; not the ones to tie, whose
  // color must be known
  const state = start(next);
  const hidden = dice
    .shuffle(threads)
    .filter(
      (t) =>
        !t.frayed.every(Boolean) &&
        !eyelets.some((_, i) => wayOut(next, state, t, i)),
    )
    .slice(0, plan.veils);
  if (hidden.length < plan.veils) return null;
  for (const thread of hidden) thread.veiled = true;
  return next;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** One random board, which may well have no solution. */
export function deal(
  dice: Dice,
  petals: readonly Petal[],
  plan: Deal,
): Board | null {
  const pieces = cutThreads(dice, petals, plan.wound + plan.loose);
  if (!pieces) return null;
  const loose = pieces.slice(0, plan.loose);
  const cells = loose.reduce((sum, p) => sum + p.length, 0);
  if (cells > COLS * ROWS * 0.76) return null;
  if (loose.some((p) => p.length > 9)) return null;
  const wound = pieces.slice(plan.loose);
  const turns = wound.reduce((sum, p) => sum + p.length, 0);
  // with every spool full nothing could ever move
  if (wound.length > plan.spools && turns > plan.spools * LONGEST * 0.8)
    return null;
  // without a table there is always an empty spool to sort on
  const idle = plan.loose || plan.sorted ? 0 : 1;
  const spools = plan.sorted
    ? wound.map((w) => [w])
    : windThreads(dice, wound, plan.spools, idle);
  const threads = layThreads(dice, loose);
  if (!spools || !threads) return null;
  const columns = plan.loose ? COLUMNS[plan.spools]! : [];
  return hinder(
    dice,
    {
      petals,
      hoopSeats: plan.hoopSeats,
      spoolTurns: LONGEST,
      cols: COLS,
      rows: plan.loose ? ROWS : 0,
      eyelets: columns.map((x) => ({ x, color: null })),
      spools,
      threads,
    },
    plan,
  );
}
