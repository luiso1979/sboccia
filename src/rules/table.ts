import type { Board, Cell, Thread } from "./types.ts";

export const sameCell = (a: Cell, b: Cell): boolean =>
  a[0] === b[0] && a[1] === b[1];

export const touching = (a: Cell, b: Cell): boolean =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

/** Up first: it is where the eyelets are. */
const STEPS: readonly Cell[] = [
  [0, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
];

export type Size = Pick<Board, "cols" | "rows">;

export const inside = ({ cols, rows }: Size, [x, y]: Cell): boolean =>
  x >= 0 && y >= 0 && x < cols && y < rows;

/** Thread id by cell (row by row), 0 where the cloth is free. */
export function occupancy(size: Size, threads: readonly Thread[]): Int16Array {
  const grid = new Int16Array(size.cols * size.rows);
  for (const thread of threads)
    for (const [x, y] of thread.cells) grid[y * size.cols + x] = thread.id;
  return grid;
}

/**
 * Ways over free cells from one cell to all the others, each as short as
 * possible and with as few turns as possible. The first cell may be taken: it
 * is the end of the thread that moves.
 */
export function explore(
  size: Size,
  grid: Int16Array,
  from: Cell,
): { steps(to: Cell): number; way(to: Cell): Cell[] | null } {
  // Dijkstra over (cell, direction): a step costs 64, a turn 1 more
  const { cols, rows } = size;
  const cost = new Int32Array(cols * rows * 4).fill(0x7fffffff);
  const back = new Int32Array(cols * rows * 4).fill(-1);
  const buckets: number[][] = [];
  const push = (node: number, value: number, parent: number): void => {
    if (value >= cost[node]!) return;
    cost[node] = value;
    back[node] = parent;
    (buckets[value] ??= []).push(node);
  };
  const free = (x: number, y: number): boolean =>
    inside(size, [x, y]) && !grid[y * cols + x];
  STEPS.forEach(([dx, dy], d) => {
    const x = from[0] + dx;
    const y = from[1] + dy;
    if (free(x, y)) push((y * cols + x) * 4 + d, 64, -1);
  });
  for (let value = 0; value < buckets.length; value++) {
    for (const node of buckets[value] ?? []) {
      if (cost[node] !== value) continue;
      const cell = node >> 2;
      const x = cell % cols;
      const y = (cell - x) / cols;
      STEPS.forEach(([dx, dy], d) => {
        if (free(x + dx, y + dy))
          push(
            ((y + dy) * cols + x + dx) * 4 + d,
            value + (d === (node & 3) ? 64 : 65),
            node,
          );
      });
    }
  }
  const best = ([x, y]: Cell): number => {
    const first = (y * cols + x) * 4;
    let node = first;
    for (let d = 1; d < 4; d++)
      if (cost[first + d]! < cost[node]!) node = first + d;
    return node;
  };
  return {
    steps(to) {
      if (sameCell(from, to)) return 0;
      if (!inside(size, to)) return Infinity;
      const value = cost[best(to)]!;
      return value === 0x7fffffff ? Infinity : value >> 6;
    },
    way(to) {
      if (sameCell(from, to)) return [from];
      if (!inside(size, to)) return null;
      const end = best(to);
      if (cost[end] === 0x7fffffff) return null;
      const path: Cell[] = [];
      for (let node = end; node >= 0; node = back[node]!) {
        const cell = node >> 2;
        path.push([cell % cols, (cell - (cell % cols)) / cols]);
      }
      path.push(from);
      return path.reverse();
    },
  };
}

/**
 * The thread after one of its ends has walked along `way`, tail first. Null if
 * the way does not start on an end, jumps, leaves the table, or crosses a taken
 * cell; the thread may take the cells its own tail has just left.
 */
export function walk(
  size: Size,
  threads: readonly Thread[],
  thread: Thread,
  way: readonly Cell[],
): Cell[] | null {
  const end = leadingEnd(thread, way);
  if (end === null) return null;
  const track = end === 1 ? [...thread.cells] : [...thread.cells].reverse();
  const length = track.length;
  const others = occupancy(
    size,
    threads.filter((t) => t !== thread),
  );
  for (const next of way.slice(1)) {
    if (!inside(size, next) || others[next[1] * size.cols + next[0]])
      return null;
    if (!touching(track[track.length - 1]!, next)) return null;
    // the last cell of the tail moves away in the same step
    if (track.slice(track.length - length + 1).some((c) => sameCell(c, next)))
      return null;
    track.push(next);
  }
  return track.slice(track.length - length);
}

/** Which end of the thread a way starts from: 0 the first cell, 1 the last. */
export function leadingEnd(thread: Thread, way: readonly Cell[]): 0 | 1 | null {
  const from = way[0];
  if (!from) return null;
  if (sameCell(from, thread.cells[thread.cells.length - 1]!)) return 1;
  return sameCell(from, thread.cells[0]!) ? 0 : null;
}
