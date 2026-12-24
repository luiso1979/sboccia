import { explore, occupancy, sameCell, touching } from "../rules/table.ts";
import type { Board, Cell, State, Thread } from "../rules/types.ts";

/**
 * A thread held by one of its ends. The end goes after the finger through the
 * free cells and the body follows; going back the way it came, it winds back.
 */
export class Grip {
  readonly thread: Thread;
  /** The end that is held: 0 the first cell, 1 the last. */
  readonly lead: 0 | 1;
  /** Body first, tail to head, then the cells walked. */
  readonly cells: Cell[];
  /** Index of the cell the head goes to, and where it is now. */
  goal: number;
  head: number;
  readonly #board: Board;
  readonly #others: Int16Array;

  constructor(board: Board, state: State, thread: Thread, lead: 0 | 1) {
    this.#board = board;
    this.thread = thread;
    this.lead = lead;
    this.cells = lead ? [...thread.cells] : [...thread.cells].reverse();
    this.goal = this.head = this.#start;
    this.#others = occupancy(
      board,
      state.threads.filter((t) => t !== thread),
    );
  }

  /** Where the head was when it was taken. */
  get #start(): number {
    return this.thread.cells.length - 1;
  }

  get headCell(): Cell {
    return this.cells[this.goal]!;
  }

  /** The cells it lies on, once the head has got to its goal. */
  get body(): readonly Cell[] {
    return this.cells.slice(this.goal - this.#start, this.goal + 1);
  }

  get isFrayed(): boolean {
    return this.thread.frayed[this.lead];
  }

  get hasMoved(): boolean {
    return this.goal !== this.#start;
  }

  get hasArrived(): boolean {
    return Math.abs(this.head - this.goal) < 0.02;
  }

  /** The way walked so far, as a move wants it. */
  get way(): readonly Cell[] {
    return this.cells.slice(this.#start, this.goal + 1);
  }

  /** Sends the head to a cell, or as near as it can get to a spot. */
  aim(target: Cell, spot: readonly [x: number, y: number] = target): void {
    if (sameCell(target, this.headCell)) return;
    const back = this.#walkedIndex(target);
    if (back >= 0) {
      this.goal = back;
      return;
    }
    const map = explore(this.#board, this.#taken(), this.headCell);
    const way = map.way(target);
    if (way) {
      this.#extend(way);
      return;
    }
    // no way there: the nearest cell within reach, ahead or behind
    const far = ([x, y]: Cell): number => Math.hypot(x - spot[0], y - spot[1]);
    let best = far(this.headCell) - 0.2;
    let near: Cell | null = null;
    for (let y = 0; y < this.#board.rows; y++)
      for (let x = 0; x < this.#board.cols; x++) {
        const cell: Cell = [x, y];
        const reachable =
          map.steps(cell) < Infinity || this.#walkedIndex(cell) >= 0;
        if (reachable && far(cell) < best) {
          best = far(cell);
          near = cell;
        }
      }
    if (near) this.aim(near);
  }

  /** Sends the head next to the end of another thread; true if it can. */
  reach(end: Cell): boolean {
    if (touching(this.headCell, end)) return true;
    const map = explore(this.#board, this.#taken(), this.headCell);
    let best = Infinity;
    let near: Cell | null = null;
    for (let i = 0; i < this.#board.cols * this.#board.rows; i++) {
      const cell: Cell = [
        i % this.#board.cols,
        Math.floor(i / this.#board.cols),
      ];
      if (touching(cell, end) && map.steps(cell) < best) {
        best = map.steps(cell);
        near = cell;
      }
    }
    const way = near && map.way(near);
    if (way) this.#extend(way);
    return !!way;
  }

  /** Moves the head for `elapsed` milliseconds; true when it has got there. */
  step(elapsed: number): boolean {
    const left = this.goal - this.head;
    // quicker when it has fallen behind, never slower than a stroll
    const speed = Math.max(16, Math.abs(left) * 13);
    const stride = (speed * elapsed) / 1000;
    this.head =
      Math.abs(left) <= stride
        ? this.goal
        : this.head + Math.sign(left) * stride;
    return this.head === this.goal;
  }

  #extend(way: readonly Cell[]): void {
    this.cells.length = this.goal + 1;
    this.head = Math.min(this.head, this.goal);
    this.cells.push(...way.slice(1));
    this.goal = this.cells.length - 1;
  }

  #walkedIndex(cell: Cell): number {
    for (let i = this.goal; i >= this.#start; i--)
      if (sameCell(this.cells[i]!, cell)) return i;
    return -1;
  }

  /** The other threads and its own body, except the head. */
  #taken(): Int16Array {
    const grid = this.#others.slice();
    for (let i = this.goal - this.#start; i < this.goal; i++) {
      const [x, y] = this.cells[i]!;
      grid[y * this.#board.cols + x] = this.thread.id;
    }
    return grid;
  }
}
