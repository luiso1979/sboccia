import { play, wayOut } from "../rules/game.ts";
import { explore, inside, occupancy, touching, walk } from "../rules/table.ts";
import type {
  Board,
  Cell,
  Color,
  Move,
  State,
  Thread,
} from "../rules/types.ts";

/*
 * Levels are searched by the hundred while the generator looks for a good one,
 * on a phone: here states are plain numbers and never become objects.
 *
 * - table: bit mask of the threads still there. Threads are never slid, so the
 *   ways out depend only on who is left;
 * - spool: base-128 digits, the top wound is the lowest, digit = color * 16 +
 *   length. Threads have at least 2 stitches: 6 wounds at most, 42 bits;
 * - hoop: 5 bits per color;
 * - petals: two 32-bit masks.
 */

const PULL = 0;
const TIE = 1;
const POUR = 2;
const RELEASE = 3;
/** type, then two 4-bit thread indexes or spools, then a spool. */
const encode = (type: number, a: number, b: number, spool: number): number =>
  (type << 12) | (a << 8) | (b << 4) | spool;

const MAX_NODES = 1 << 18;
const INDEX_SIZE = MAX_NODES * 2;

/** Shared by all the solvers: only one search runs at a time. */
interface Arena {
  readonly table: Uint16Array;
  readonly spools: Float64Array;
  readonly hoop: Int32Array;
  readonly lo: Int32Array;
  readonly hi: Int32Array;
  readonly depth: Uint8Array;
  readonly parent: Int32Array;
  readonly how: Uint16Array;
  /** 1 once its moves have been looked at. */
  readonly done: Uint8Array;
  readonly index: Int32Array;
}
const MAX_SPOOLS = 8;
let arena: Arena | null = null;
const getArena = (): Arena =>
  (arena ??= {
    table: new Uint16Array(MAX_NODES),
    spools: new Float64Array(MAX_NODES * MAX_SPOOLS),
    hoop: new Int32Array(MAX_NODES),
    lo: new Int32Array(MAX_NODES),
    hi: new Int32Array(MAX_NODES),
    depth: new Uint8Array(MAX_NODES),
    parent: new Int32Array(MAX_NODES),
    how: new Uint16Array(MAX_NODES),
    done: new Uint8Array(MAX_NODES),
    index: new Int32Array(INDEX_SIZE),
  });

export interface Solution {
  /** "impossible" is certain, "unknown" means the search gave up. */
  readonly status: "solved" | "impossible" | "unknown";
  /** As few as can be, for someone who never slides a thread. */
  readonly moves: readonly Move[];
  readonly visited: number;
}

/** Random numbers in [0, 1). */
export type Random = () => number;

/** A thread frayed at both ends leaves tied behind another of its color. */
interface Knot {
  readonly thread: number;
  readonly into: number;
  /** Bit mask of the spools it can then reach. */
  readonly spools: number;
  readonly length: number;
}

interface Exits {
  /** By thread: bit mask of the spools within reach. */
  readonly ways: Uint8Array;
  readonly knots: readonly Knot[];
}

/**
 * How `thread` can reach an end of `into` so that the two leave at once
 * through the other end, with the spools in reach.
 */
function knotsBetween(
  board: Board,
  threads: readonly Thread[],
  thread: Thread,
  into: Thread,
): { way: Cell[]; spools: number }[] {
  const found: { way: Cell[]; spools: number }[] = [];
  const grid = occupancy(board, threads);
  const ends = (t: Thread): readonly [Cell, Cell] => [
    t.cells[0]!,
    t.cells[t.cells.length - 1]!,
  ];
  for (const from of ends(thread)) {
    const map = explore(board, grid, from);
    ends(into).forEach((knot, at) => {
      if (into.frayed[1 - at]) return;
      // the free cell next to the knot that is nearest to the walking end
      let near: Cell | null = null;
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [-1, 0],
        [0, 1],
      ] as const) {
        const cell: Cell = [knot[0] + dx, knot[1] + dy];
        const steps = inside(board, cell) ? map.steps(cell) : Infinity;
        if (steps < (near ? map.steps(near) : Infinity)) near = cell;
      }
      if (touching(from, knot)) near = from;
      const way = near && map.way(near);
      const walked = way && walk(board, threads, thread, way);
      if (!walked) return;
      const after = threads.map((t) =>
        t === thread ? { ...t, cells: walked } : t,
      );
      const out = explore(board, occupancy(board, after), ends(into)[1 - at]!);
      const spools = board.eyelets.reduce(
        (mask, { x }, i) =>
          out.steps([x, 0]) < Infinity ? mask | (1 << i) : mask,
        0,
      );
      if (spools) found.push({ way: [...way, knot], spools });
    });
  }
  return found;
}

export class Solver {
  readonly #board: Board;
  readonly #state: State;
  readonly #count: number;
  readonly #code: number[];
  readonly #length: number[];
  /** By thread: bit mask of the spools whose eyelet takes its color. */
  readonly #allowed: number[];
  readonly #button: (Color | null)[];
  readonly #exits = new Map<number, Exits>();

  readonly #petalColor: number[];
  readonly #petalLo: number[];
  readonly #petalHi: number[];
  readonly #depLo: number[];
  readonly #depHi: number[];
  readonly #allLo: number;
  readonly #allHi: number;
  /** By color: its petals. */
  readonly #colorLo: number[] = [];
  readonly #colorHi: number[] = [];

  readonly #table: number;
  readonly #spools: readonly number[];
  readonly #hoop: number;
  readonly #startLo: number;
  readonly #startHi: number;

  // scratch, by color
  readonly #stitches = new Int32Array(8);
  // left behind by #bloom
  readonly #left = new Int32Array(8);
  #lo = 0;
  #hi = 0;

  constructor(board: Board, state: State) {
    this.#board = board;
    this.#state = state;
    this.#count = board.spools.length;
    const { threads } = state;
    this.#length = threads.map((t) => t.cells.length);
    this.#code = threads.map((t) => t.color * 16 + t.cells.length);
    this.#button = threads.map((t) => t.button);
    this.#allowed = threads.map((t) =>
      board.eyelets.reduce(
        (mask, e, i) =>
          e.color === null || e.color === t.color ? mask | (1 << i) : mask,
        0,
      ),
    );

    const { petals } = board;
    const low = (ids: readonly number[]): number =>
      ids.reduce((m, id) => (id < 32 ? m | (1 << id) : m), 0);
    const high = (ids: readonly number[]): number =>
      ids.reduce((m, id) => (id < 32 ? m : m | (1 << (id - 32))), 0);
    const ids = petals.map((p) => p.id);
    this.#petalColor = petals.map((p) => p.color);
    this.#petalLo = ids.map((id) => low([id]));
    this.#petalHi = ids.map((id) => high([id]));
    this.#depLo = petals.map((p) => low(p.deps));
    this.#depHi = petals.map((p) => high(p.deps));
    this.#allLo = low(ids);
    this.#allHi = high(ids);
    for (let color = 0; color < this.#left.length; color++) {
      const own = ids.filter((id) => petals[id]!.color === color);
      this.#colorLo.push(low(own));
      this.#colorHi.push(high(own));
    }

    const open = ids.filter((id) => state.open[id]);
    this.#table = (1 << threads.length) - 1;
    this.#spools = state.spools.map((spool) =>
      spool.reduce((v, w) => v * 128 + w.color * 16 + w.length, 0),
    );
    this.#hoop = state.hoop.reduce(
      (sum, w) => sum + (w.length << (w.color * 5)),
      0,
    );
    this.#startLo = low(open);
    this.#startHi = high(open);
  }

  #isHeld(thread: number, lo: number, hi: number): boolean {
    const button = this.#button[thread]!;
    if (button === null) return false;
    const needLo = this.#colorLo[button]!;
    const needHi = this.#colorHi[button]!;
    return (lo & needLo) !== needLo || (hi & needHi) !== needHi;
  }

  /** Who can leave the table, given who is left on it. */
  #exitsOf(table: number): Exits {
    const known = this.#exits.get(table);
    if (known) return known;
    const board = this.#board;
    const { cols, rows, eyelets } = board;
    const { threads } = this.#state;
    const size = cols * rows;
    const left = threads.filter((_, t) => table & (1 << t));
    const taken = occupancy(board, left);
    const ways = new Uint8Array(threads.length);
    const seen = new Uint8Array(size);
    const stack: number[] = [];
    eyelets.forEach(({ x: door }, spool) => {
      // flood from the cell under the eyelet, then see which ends touch it
      seen.fill(0);
      if (!taken[door]) {
        stack.push(door);
        seen[door] = 1;
      }
      while (stack.length) {
        const c = stack.pop()!;
        const x = c % cols;
        const around = [
          c - cols,
          c + cols,
          x > 0 ? c - 1 : -1,
          x < cols - 1 ? c + 1 : -1,
        ];
        for (const n of around) {
          if (n < 0 || n >= size || seen[n] || taken[n]) continue;
          seen[n] = 1;
          stack.push(n);
        }
      }
      threads.forEach((thread, t) => {
        if (!(table & (1 << t))) return;
        thread.frayed.forEach((frayed, end) => {
          if (frayed) return;
          const [x, y] = thread.cells[end ? thread.cells.length - 1 : 0]!;
          const c = y * cols + x;
          if (
            c === door ||
            (y > 0 && seen[c - cols]) ||
            (y < rows - 1 && seen[c + cols]) ||
            (x > 0 && seen[c - 1]) ||
            (x < cols - 1 && seen[c + 1])
          )
            ways[t]! |= 1 << spool;
        });
      });
    });
    const knots: Knot[] = [];
    left.forEach((thread) => {
      if (!thread.frayed.every(Boolean)) return;
      left.forEach((into) => {
        const length = thread.cells.length + into.cells.length;
        if (into === thread || into.color !== thread.color) return;
        if (length > board.spoolTurns) return;
        const spools = knotsBetween(board, left, thread, into).reduce(
          (mask, knot) => mask | knot.spools,
          0,
        );
        if (spools)
          knots.push({
            thread: threads.indexOf(thread),
            into: threads.indexOf(into),
            spools,
            length,
          });
      });
    });
    const exits = { ways, knots };
    this.#exits.set(table, exits);
    return exits;
  }

  /** Same rule as `bloom` in rules/game.ts: see #left, #lo and #hi. */
  #bloom(hoop: number, lo: number, hi: number): void {
    const left = this.#left;
    for (let c = 0; c < left.length; c++) {
      left[c] = hoop & 31;
      hoop >>>= 5;
    }
    for (let p = 0; p < this.#petalColor.length; p++) {
      const color = this.#petalColor[p]!;
      if (!left[color]) continue;
      const pLo = this.#petalLo[p]!;
      const pHi = this.#petalHi[p]!;
      if (lo & pLo || hi & pHi) continue;
      const dLo = this.#depLo[p]!;
      const dHi = this.#depHi[p]!;
      if ((lo & dLo) !== dLo || (hi & dHi) !== dHi) continue;
      lo |= pLo;
      hi |= pHi;
      left[color]--;
    }
    this.#lo = lo;
    this.#hi = hi;
  }

  #packLeft(): number {
    let packed = 0;
    for (let c = this.#left.length - 1; c >= 0; c--)
      packed = (packed << 5) | this.#left[c]!;
    return packed;
  }

  /**
   * A*: with `haste` 1 the solution is the shortest there is. The higher it is
   * the sooner some solution turns up, a little longer.
   */
  solve(budget: number, haste = 1): Solution {
    const n = this.#count;
    const { spoolTurns, hoopSeats } = this.#board;
    const { table, spools, hoop, lo, hi, depth, parent, how, done, index } =
      getArena();
    index.fill(-1);
    const next = new Float64Array(n);
    let size = 0;
    const isFull = (): boolean => size >= MAX_NODES - 64;

    /** With the table empty the spools are all alike, whatever their order. */
    const sameSpools = (known: number, anyOrder: boolean): boolean => {
      const at = known * MAX_SPOOLS;
      if (!anyOrder) {
        for (let i = 0; i < n; i++)
          if (spools[at + i] !== next[i]) return false;
        return true;
      }
      let used = 0;
      for (let i = 0; i < n; i++) {
        let j = 0;
        while (j < n && (used & (1 << j) || spools[at + j] !== next[i])) j++;
        if (j === n) return false;
        used |= 1 << j;
      }
      return true;
    };

    /** Adds the state in `next`, unless one at least as good is known. */
    const add = (
      t: number,
      h: number,
      l: number,
      r: number,
      g: number,
      from: number,
      move: number,
    ): void => {
      let hash = Math.imul(t ^ 0x9e3779b9, 0x85ebca6b) ^ h;
      hash = Math.imul(hash ^ (hash >>> 15), 0xc2b2ae35) ^ l;
      hash = Math.imul(hash ^ (hash >>> 13), 0x27d4eb2f) ^ r;
      for (let i = 0; i < n; i++) {
        const s = next[i]!;
        let mixed = Math.imul((s | 0) ^ (t ? i + 1 : 0), 0x85ebca6b);
        mixed = Math.imul(
          mixed ^ (mixed >>> 14) ^ (s / 0x100000000),
          0xc2b2ae35,
        );
        hash = (hash + (mixed ^ (mixed >>> 15))) | 0;
      }
      hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
      let slot = (hash ^ (hash >>> 15)) & (INDEX_SIZE - 1);
      let id = -1;
      for (; ; slot = (slot + 1) & (INDEX_SIZE - 1)) {
        const known = index[slot]!;
        if (known < 0) break;
        if (
          table[known] === t &&
          hoop[known] === h &&
          lo[known] === l &&
          hi[known] === r &&
          sameSpools(known, !t)
        ) {
          if (done[known] || depth[known]! <= g) return;
          id = known;
          break;
        }
      }
      if (id < 0) {
        id = size++;
        index[slot] = id;
        table[id] = t;
        hoop[id] = h;
        lo[id] = l;
        hi[id] = r;
        done[id] = 0;
      }
      depth[id] = g;
      parent[id] = from;
      how[id] = move;
      for (let i = 0; i < n; i++) spools[id * MAX_SPOOLS + i] = next[i]!;
      const rank = Math.round((g + this.#atLeast(t, next) * haste) * 4);
      (queue[rank] ??= []).push(id, g);
      if (rank < priority) priority = rank;
    };

    const queue: number[][] = [];
    let priority = 0;
    for (let i = 0; i < n; i++) next[i] = this.#spools[i]!;
    add(this.#table, this.#hoop, this.#startLo, this.#startHi, 0, -1, 0);

    let end = -1;
    let visited = 0;
    while (visited < budget && !isFull()) {
      while (priority < queue.length && !queue[priority]?.length) priority++;
      const bucket = queue[priority];
      if (!bucket) break;
      const queued = bucket.pop()!;
      const id = bucket.pop()!;
      if (done[id] || depth[id] !== queued) continue;
      done[id] = 1;
      const t = table[id]!;
      const h = hoop[id]!;
      const l = lo[id]!;
      const r = hi[id]!;
      if (l === this.#allLo && r === this.#allHi) {
        end = id;
        break;
      }
      const g = queued + 1;
      const at = id * MAX_SPOOLS;
      visited++;
      const load = (): void => {
        for (let i = 0; i < n; i++) next[i] = spools[at + i]!;
      };
      const seats = hoopSeats - digits(h);

      // A color all on one spool that the flower takes whole has nothing to
      // wait for: no need to look at anything else.
      let sure = false;
      for (let i = 0; i < n && !sure; i++) {
        const spool = spools[at + i]!;
        if (!spool || spool >= 128 || (spool & 15) > seats) continue;
        const color = spool >> 4;
        this.#bloom(h + ((spool & 15) << (color * 5)), l, r);
        if (this.#left[color]) continue;
        load();
        next[i] = 0;
        sure = !(this.#colorsIn(t, next) & (1 << color));
        if (sure)
          add(
            t,
            this.#packLeft(),
            this.#lo,
            this.#hi,
            g,
            id,
            encode(RELEASE, 0, 0, i),
          );
      }
      if (sure) continue;

      // At a tie the last ones added are looked at first: simpler moves win.
      for (let i = 0; i < n; i++) {
        const spool = spools[at + i]!;
        if (!spool) continue;
        const top = spool % 128;
        for (let j = 0; j < n; j++) {
          const other = spools[at + j]!;
          if (i === j) continue;
          // on an empty spool a lone thread changes only its eyelet
          if (!other && spool < 128 && !t) continue;
          if (turns(other) + (top & 15) > spoolTurns) continue;
          load();
          next[i] = (spool - top) / 128;
          next[j] = push(other, top);
          add(t, h, l, r, g, id, encode(POUR, i, 0, j));
        }
      }

      if (t) {
        const { ways, knots } = this.#exitsOf(t);
        for (let k = 0; k < ways.length; k++) {
          const reach = ways[k]! & this.#allowed[k]!;
          if (!reach || this.#isHeld(k, l, r)) continue;
          for (let i = 0; i < n; i++) {
            const spool = spools[at + i]!;
            if (!(reach & (1 << i))) continue;
            if (turns(spool) + this.#length[k]! > spoolTurns) continue;
            load();
            next[i] = push(spool, this.#code[k]!);
            add(t & ~(1 << k), h, l, r, g, id, encode(PULL, k, 0, i));
          }
        }
        for (const { thread, into, spools: reach, length } of knots) {
          if (this.#isHeld(thread, l, r) || this.#isHeld(into, l, r)) continue;
          for (let i = 0; i < n; i++) {
            const spool = spools[at + i]!;
            if (!(reach & this.#allowed[into]! & (1 << i))) continue;
            if (turns(spool) + length > spoolTurns) continue;
            load();
            next[i] = push(spool, (this.#code[into]! & ~15) + length);
            const left = t & ~(1 << thread) & ~(1 << into);
            add(left, h, l, r, g + 1, id, encode(TIE, thread, into, i));
          }
        }
      }

      for (let i = 0; i < n; i++) {
        const spool = spools[at + i]!;
        if (!spool || spool >= 128 || (spool & 15) > seats) continue;
        this.#bloom(h + ((spool & 15) << ((spool >> 4) * 5)), l, r);
        load();
        next[i] = 0;
        add(
          t,
          this.#packLeft(),
          this.#lo,
          this.#hi,
          g,
          id,
          encode(RELEASE, 0, 0, i),
        );
      }
    }

    if (end < 0) {
      const searched = visited < budget && !isFull();
      const status = searched ? "impossible" : "unknown";
      return { status, moves: [], visited };
    }
    const codes: number[] = [];
    for (let id = end; parent[id]! >= 0; id = parent[id]!) codes.push(how[id]!);
    return {
      status: "solved",
      moves: this.#translate(codes.reverse()),
      visited,
    };
  }

  /** Bit mask of the colors still on the table or on a spool. */
  #colorsIn(table: number, spools: Float64Array): number {
    let colors = 0;
    for (let k = 0; k < this.#code.length; k++)
      if (table & (1 << k)) colors |= 1 << (this.#code[k]! >> 4);
    for (let spool of spools)
      for (; spool > 0; spool = Math.floor(spool / 128))
        colors |= 1 << ((spool % 128) >> 4);
    return colors;
  }

  /**
   * Moves that are needed whatever happens: one to pull each thread, one to
   * take each wound off the one below it, and for each color as many releases
   * as the spools it would fill.
   */
  #atLeast(table: number, spools: Float64Array): number {
    const stitches = this.#stitches;
    stitches.fill(0);
    let moves = 0;
    for (let k = 0; k < this.#code.length; k++)
      if (table & (1 << k)) {
        moves++;
        stitches[this.#code[k]! >> 4]! += this.#length[k]!;
      }
    for (let spool of spools)
      for (; spool > 0; spool = Math.floor(spool / 128)) {
        if (spool >= 128) moves++;
        stitches[(spool % 128) >> 4]! += spool % 16;
      }
    for (const count of stitches)
      moves += Math.ceil(count / this.#board.spoolTurns);
    return moves;
  }

  /** From the solver's codes to moves of the game, with their ways. */
  #translate(codes: readonly number[]): Move[] {
    const board = this.#board;
    const moves: Move[] = [];
    let state = this.#state;
    const go = (move: Move): void => {
      moves.push(move);
      state = play(board, state, move).state;
    };
    const find = (index: number): Thread =>
      state.threads.find((t) => t.id === this.#state.threads[index]!.id)!;
    for (const code of codes) {
      const type = code >> 12;
      const a = (code >> 8) & 15;
      const b = (code >> 4) & 15;
      const spool = code & 15;
      if (type === RELEASE) go({ type: "release", spool });
      else if (type === POUR) go({ type: "pour", from: a, to: spool });
      else {
        let thread = find(a);
        if (type === TIE) {
          const into = find(b);
          const { way } = knotsBetween(board, state.threads, thread, into).find(
            (knot) => knot.spools & (1 << spool),
          )!;
          go({ type: "graft", thread: thread.id, into: into.id, way });
          thread = find(b);
        }
        const way = wayOut(board, state, thread, spool)!;
        go({ type: "pull", thread: thread.id, spool, way });
      }
    }
    return moves;
  }

  /**
   * How often someone who plays sensibly but never thinks ahead, nor steps
   * back, gets to the end: the measure of how easy a level is.
   */
  casualWins(games: number, random: Random): number {
    const n = this.#count;
    const { spoolTurns, hoopSeats } = this.#board;
    const options: number[] = [];
    const weights: number[] = [];
    const load = new Float64Array(n);
    let wins = 0;
    for (let game = 0; game < games; game++) {
      const spools = [...this.#spools];
      let t = this.#table;
      let h = this.#hoop;
      let l = this.#startLo;
      let r = this.#startHi;
      let back = -1;
      for (let step = 0; step < 100; step++) {
        if (l === this.#allLo && r === this.#allHi) {
          wins++;
          break;
        }
        options.length = 0;
        weights.length = 0;
        const seats = hoopSeats - digits(h);
        for (let i = 0; i < n; i++) load[i] = turns(spools[i]!);
        for (let i = 0; i < n; i++) {
          const spool = spools[i]!;
          if (!spool) continue;
          const top = spool % 128;
          if (spool < 128 && (spool & 15) <= seats) {
            // sees whether the flower wants that color now
            const color = spool >> 4;
            this.#bloom(h + ((spool & 15) << (color * 5)), l, r);
            const wanted = this.#lo !== l || this.#hi !== r;
            options.push(encode(RELEASE, 0, 0, i));
            weights.push(!this.#left[color] ? 60 : wanted ? 12 : 1);
          }
          for (let j = 0; j < n; j++) {
            const other = spools[j]!;
            if (i === j || load[j]! + (top & 15) > spoolTurns) continue;
            const move = encode(POUR, i, 0, j);
            if (!other && spool < 128 && !t) continue;
            options.push(move);
            weights.push(
              move === back
                ? 0.01
                : !other
                  ? spool < 128
                    ? 0.2
                    : 3
                  : (other % 128) >> 4 === top >> 4
                    ? 14
                    : 1,
            );
          }
        }
        if (t) {
          const { ways, knots } = this.#exitsOf(t);
          const consider = (
            type: number,
            thread: number,
            into: number,
            reach: number,
            color: number,
            length: number,
          ): void => {
            for (let i = 0; i < n; i++) {
              if (!(reach & (1 << i)) || load[i]! + length > spoolTurns)
                continue;
              const other = spools[i]!;
              options.push(encode(type, thread, into, i));
              weights.push(!other ? 6 : (other % 128) >> 4 === color ? 14 : 2);
            }
          };
          for (let k = 0; k < ways.length; k++)
            if (ways[k] && !this.#isHeld(k, l, r))
              consider(
                PULL,
                k,
                0,
                ways[k]! & this.#allowed[k]!,
                this.#code[k]! >> 4,
                this.#length[k]!,
              );
          for (const { thread, into, spools: reach, length } of knots)
            if (!this.#isHeld(thread, l, r) && !this.#isHeld(into, l, r))
              consider(
                TIE,
                thread,
                into,
                reach & this.#allowed[into]!,
                this.#code[into]! >> 4,
                length,
              );
        }
        if (!options.length) break;
        let total = 0;
        for (const w of weights) total += w;
        let pick = random() * total;
        let chosen = 0;
        while (chosen < weights.length - 1 && pick >= weights[chosen]!)
          pick -= weights[chosen++]!;

        const code = options[chosen]!;
        const type = code >> 12;
        const a = (code >> 8) & 15;
        const b = (code >> 4) & 15;
        const s = code & 15;
        back = -1;
        if (type === RELEASE) {
          const spool = spools[s]!;
          spools[s] = 0;
          this.#bloom(h + ((spool & 15) << ((spool >> 4) * 5)), l, r);
          h = this.#packLeft();
          l = this.#lo;
          r = this.#hi;
        } else if (type === POUR) {
          const top = spools[a]! % 128;
          spools[a] = (spools[a]! - top) / 128;
          spools[s] = push(spools[s]!, top);
          back = encode(POUR, s, 0, a);
        } else {
          t &= ~(1 << a);
          let wound = this.#code[a]!;
          if (type === TIE) {
            t &= ~(1 << b);
            wound += this.#length[b]!;
          }
          spools[s] = push(spools[s]!, wound);
        }
      }
    }
    return wins / games;
  }
}

/** Same rule as `wind` in rules/game.ts. */
function push(spool: number, code: number): number {
  const top = spool % 128;
  return spool > 0 && top >> 4 === code >> 4
    ? spool + (code & 15)
    : spool * 128 + code;
}

function turns(spool: number): number {
  let sum = 0;
  for (; spool > 0; spool = Math.floor(spool / 128)) sum += spool % 16;
  return sum;
}

function digits(hoop: number): number {
  let sum = 0;
  for (; hoop; hoop >>>= 5) sum += hoop & 31;
  return sum;
}
