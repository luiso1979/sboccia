import type { Level } from "../generator/level.ts";
import {
  isHeld,
  isLegal,
  isStuck,
  refuseGraft,
  refusePour,
  refusePull,
  refuseRelease,
  wayOut,
} from "../rules/game.ts";
import { sameCell } from "../rules/table.ts";
import type { Cell, Move, Refusal, State, Thread } from "../rules/types.ts";
import { FLANGE, RIM, SPOOL_HALF, TURN_HEIGHT } from "../theme/embroidery.ts";
import type { Point } from "../theme/shapes.ts";
import type { Selection } from "./front.ts";
import { Grip } from "./grip.ts";
import { centerOf } from "./layout.ts";
import { Scene } from "./scene.ts";
import { Session } from "./session.ts";
import type { Sound } from "./sound.ts";

export type Notice = Refusal | "stuck" | "tie-first";

export interface GameEvents {
  /** After every move, forwards or backwards; the last one completes it. */
  readonly onChange: (moves: readonly Move[], isComplete: boolean) => void;
  /** Something to tell; null when it no longer matters. */
  readonly onNotice: (notice: Notice | null) => void;
  /** The last petal is open and the flower has taken its breath. */
  readonly onBloom: () => void;
}

type Spot =
  | { readonly type: "spool"; readonly index: number }
  | { readonly type: "thread"; readonly thread: Thread; readonly end: 0 | 1 }
  | { readonly type: "hoop" }
  | { readonly type: "cloth" };

interface Press {
  readonly pointer: number;
  readonly spot: Spot;
  readonly at: Point;
  dragging: boolean;
}

/** Pixels before a touch becomes a drag. */
const SLOP = 7;

/** One game on the screen: hands, rules and scene together. */
export class Game {
  readonly #level: Level;
  readonly #session: Session;
  readonly #scene: Scene;
  readonly #sound: Sound;
  readonly #events: GameEvents;
  readonly #root: HTMLElement;
  readonly #listening = new AbortController();
  #press: Press | null = null;
  #selection: Selection = null;
  #grip: Grip | null = null;
  /** The thread the one in hand is tied to if the finger lets go. */
  #tie: { readonly into: Thread; readonly end: Cell } | null = null;
  #told: Notice | null = null;

  constructor(
    root: HTMLElement,
    level: Level,
    moves: readonly Move[],
    sound: Sound,
    events: GameEvents,
  ) {
    this.#root = root;
    this.#level = level;
    this.#session = new Session(level.board, moves);
    this.#sound = sound;
    this.#events = events;
    this.#scene = new Scene(
      root,
      level.board,
      level.flower,
      this.#state,
      sound,
    );
    const { signal } = this.#listening;
    root.addEventListener("pointerdown", this.#down, { signal });
    root.addEventListener("pointermove", this.#move, { signal });
    root.addEventListener("pointerup", this.#up, { signal });
    root.addEventListener("pointercancel", this.#cancel, { signal });
  }

  get #state(): State {
    return this.#session.state;
  }

  get states(): readonly State[] {
    return this.#session.states;
  }

  get moves(): readonly Move[] {
    return this.#session.moves;
  }

  get openPetals(): number {
    return this.#state.open.filter(Boolean).length;
  }

  get scene(): Scene {
    return this.#scene;
  }

  resize(width: number, height: number, density: number): void {
    this.#cancel();
    this.#scene.resize(width, height, density);
  }

  destroy(): void {
    this.#listening.abort();
    this.#scene.destroy();
  }

  /** Takes back the last moves. */
  undo(count = 1): void {
    if (this.#session.isComplete) return;
    this.#sound.wake();
    this.#cancel();
    this.#choose(null);
    for (let i = 0; i < count; i++) {
      const undone = this.#session.undo();
      if (!undone) break;
      if (i < count - 1 && this.moves.length) this.#scene.show(this.#state);
      else this.#scene.rewind(undone.move, this.#state, undone.after);
    }
    this.#events.onNotice(null);
    this.#events.onChange(this.moves, false);
  }

  /** Shows a move without making it. */
  suggest(move: Move): void {
    this.#choose(null);
    this.#scene.suggest(move);
  }

  #play(move: Move): void {
    const { board } = this.#level;
    const before = this.#state;
    if (!isLegal(board, before, move)) return;
    this.#choose(null);
    this.#grip = null;
    const { opened } = this.#session.play(move);
    const after = this.#state;
    const { isComplete } = this.#session;
    this.#scene.perform(move, before, after, opened, () => {
      if (isComplete) this.#scene.celebrate(this.#events.onBloom);
    });
    this.#events.onNotice(isStuck(board, after) ? "stuck" : null);
    this.#events.onChange(this.moves, isComplete);
  }

  #refuse(notice: Notice, spool: number | null = null): void {
    this.#scene.refuse(spool);
    this.#events.onNotice(notice);
  }

  // ---------------------------------------------------------------- touch

  #pointOf(event: PointerEvent): Point {
    const box = this.#root.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  /** What is under a point. */
  #spotAt({ x, y }: Point): Spot {
    const { layout } = this.#scene;
    const { board } = this.#level;
    const spool = this.#spoolAt({ x, y });
    if (spool !== null) return { type: "spool", index: spool };
    const { hoop, scale } = layout;
    if (Math.hypot(x - hoop.x, y - hoop.y) < hoop.radius + RIM * scale)
      return { type: "hoop" };
    if (!board.rows) return { type: "cloth" };
    // the nearest stitch, within reach of a fingertip
    let near: Spot = { type: "cloth" };
    let best = layout.cell * 0.85;
    for (const thread of this.#state.threads)
      thread.cells.forEach((cell, i) => {
        const at = centerOf(layout, cell);
        const last = thread.cells.length - 1;
        // the ends are easier to take than the middle
        const ease = i === 0 || i === last ? 0.8 : 1;
        const distance = Math.hypot(x - at.x, y - at.y) * ease;
        if (distance >= best) return;
        best = distance;
        near = { type: "thread", thread, end: i * 2 > last ? 1 : 0 };
      });
    return near;
  }

  #spoolAt({ x, y }: Point): number | null {
    const { spools, spoolScale, scale } = this.#scene.layout;
    const { board } = this.#level;
    const tall =
      (board.spoolTurns * TURN_HEIGHT + FLANGE * 2 + 10) * spoolScale;
    const below = (board.rows ? 26 : FLANGE + 12) * scale;
    const half = Math.max(24, (SPOOL_HALF + 9) * spoolScale);
    const at = spools.findIndex(
      (s) => Math.abs(x - s.x) <= half && y > s.y - tall && y < s.y + below,
    );
    return at < 0 ? null : at;
  }

  readonly #down = (event: PointerEvent): void => {
    if (this.#press || !event.isPrimary || event.button > 0) return;
    if (this.#session.isComplete) return;
    event.preventDefault();
    this.#sound.wake();
    this.#root.setPointerCapture(event.pointerId);
    const at = this.#pointOf(event);
    const spot = this.#spotAt(at);
    this.#press = { pointer: event.pointerId, spot, at, dragging: false };
    this.#told = null;
    if (spot.type === "spool" && this.#state.spools[spot.index]!.length)
      this.#scene.press(spot.index, true);
  };

  readonly #move = (event: PointerEvent): void => {
    const press = this.#press;
    if (press?.pointer !== event.pointerId) return;
    const at = this.#pointOf(event);
    if (!press.dragging) {
      if (Math.hypot(at.x - press.at.x, at.y - press.at.y) < SLOP) return;
      if (!this.#take(press)) return;
    }
    if (press.spot.type === "thread") this.#lead(at);
    else if (press.spot.type === "spool") this.#pullOff(press.spot.index, at);
  };

  /** The touch becomes a drag, if there is something to drag. */
  #take(press: Press): boolean {
    const { spot } = press;
    if (spot.type === "thread") {
      const { thread, end } = spot;
      if (isHeld(this.#level.board, this.#state, thread)) {
        this.#press = null;
        this.#refuse("held");
        return false;
      }
      this.#choose(null);
      this.#grip = new Grip(this.#level.board, this.#state, thread, end);
      this.#scene.hold(this.#grip);
    } else if (spot.type === "spool") {
      if (!this.#state.spools[spot.index]!.length) return false;
      this.#choose(null);
    } else return false;
    press.dragging = true;
    return true;
  }

  /** The end of the thread goes after the finger. */
  #lead(at: Point): void {
    const grip = this.#grip!;
    const { layout } = this.#scene;
    const { board } = this.#level;
    this.#tie = null;
    const spool = this.#eyeletAt(at);
    if (spool !== null) {
      const refusal = grip.isFrayed
        ? grip.thread.frayed.every(Boolean)
          ? "tie-first"
          : "frayed"
        : refusePull(board, this.#state, grip.thread, spool);
      const door: Cell = [board.eyelets[spool]!.x, 0];
      grip.aim(door);
      if (refusal) this.#tellOnce(refusal, spool);
      else if (sameCell(grip.headCell, door)) {
        this.#press = null;
        this.#play({
          type: "pull",
          thread: grip.thread.id,
          spool,
          way: grip.way,
        });
        return;
      }
      this.#scene.aimAt({ spools: [] });
      return;
    }
    const x = (at.x - layout.table.x) / layout.cell - 0.5;
    const y = (at.y - layout.table.y) / layout.cell - 0.5;
    const cell: Cell = [
      Math.min(Math.max(Math.round(x), 0), board.cols - 1),
      Math.min(Math.max(Math.round(y), 0), board.rows - 1),
    ];
    const other = this.#state.threads.find(
      (t) => t !== grip.thread && t.cells.some((c) => sameCell(c, cell)),
    );
    const isEnd =
      !!other &&
      [other.cells[0]!, other.cells[other.cells.length - 1]!].some((c) =>
        sameCell(c, cell),
      );
    if (other && isEnd && other.color === grip.thread.color) {
      const refusal = refuseGraft(board, this.#state, grip.thread, other);
      if (refusal) this.#tellOnce(refusal, null);
      else if (grip.reach(cell)) this.#tie = { into: other, end: cell };
    } else grip.aim(cell, [x, y]);
    this.#scene.aimAt({ spools: [], ends: this.#tie ? [this.#tie.end] : [] });
  }

  /** The eyelet a finger above the table is going to. */
  #eyeletAt(at: Point): number | null {
    const { eyelets, cell, scale } = this.#scene.layout;
    const first = eyelets[0];
    if (!first || at.y > first.y + 4 * scale) return null;
    let near: number | null = null;
    let best = cell;
    eyelets.forEach(({ x }, i) => {
      const distance = Math.abs(at.x - x);
      if (distance < best) {
        best = distance;
        near = i;
      }
    });
    return near;
  }

  #tellOnce(notice: Notice, spool: number | null): void {
    if (this.#told === notice) return;
    this.#told = notice;
    this.#refuse(notice, spool);
  }

  /** The top thread of a spool follows the finger. */
  #pullOff(from: number, at: Point): void {
    this.#scene.dangle(from, at);
    const to = this.#spoolAt(at);
    const fits =
      to !== null && !refusePour(this.#level.board, this.#state, from, to);
    this.#scene.aimAt({ spools: fits ? [to] : [] });
  }

  readonly #up = (event: PointerEvent): void => {
    const press = this.#press;
    if (press?.pointer !== event.pointerId) return;
    // Safari unlocks the sound when the finger is lifted
    this.#sound.wake();
    const at = this.#pointOf(event);
    this.#press = null;
    const { spot } = press;
    if (spot.type === "spool") this.#scene.press(spot.index, false);
    if (!press.dragging) this.#tap(spot);
    else if (spot.type === "thread") this.#drop();
    else if (spot.type === "spool") this.#lay(spot.index, at);
  };

  readonly #cancel = (): void => {
    const press = this.#press;
    this.#press = null;
    this.#grip = null;
    if (press?.spot.type === "spool")
      this.#scene.press(press.spot.index, false);
    if (press?.dragging) this.#scene.letGo();
  };

  /** Lets go of a thread on the table. */
  #drop(): void {
    const grip = this.#grip;
    if (!grip) return;
    this.#grip = null;
    const { thread, way } = grip;
    if (this.#tie) {
      const { into, end } = this.#tie;
      this.#tie = null;
      this.#play({
        type: "graft",
        thread: thread.id,
        into: into.id,
        way: [...way, end],
      });
    } else if (grip.hasMoved)
      this.#play({ type: "slide", thread: thread.id, way });
    else this.#scene.letGo();
  }

  /** Lets go of a thread taken from a spool. */
  #lay(from: number, at: Point): void {
    const to = this.#spoolAt(at);
    const { board } = this.#level;
    this.#scene.letGo();
    if (to !== null && to !== from) {
      const refusal = refusePour(board, this.#state, from, to);
      if (refusal) this.#refuse(refusal, to);
      else this.#play({ type: "pour", from, to });
    } else if (to === null && this.#spotAt(at).type === "hoop")
      this.#release(from);
  }

  #release(spool: number): boolean {
    const refusal = refuseRelease(this.#level.board, this.#state, spool);
    if (refusal === "empty") return false;
    if (refusal) this.#refuse(refusal, spool);
    else this.#play({ type: "release", spool });
    return !refusal;
  }

  // ----------------------------------------------------------------- taps

  #choose(selection: Selection): void {
    this.#selection = selection;
    const { board } = this.#level;
    const spools = this.#state.spools.flatMap((_, i) => {
      if (!selection) return [];
      if (selection.type === "spool")
        return refusePour(board, this.#state, selection.index, i) ? [] : [i];
      const thread = this.#state.threads.find((t) => t.id === selection.id);
      return thread &&
        !refusePull(board, this.#state, thread, i) &&
        wayOut(board, this.#state, thread, i)
        ? [i]
        : [];
    });
    this.#scene.select(selection, { spools });
  }

  #tap(spot: Spot): void {
    const chosen = this.#selection;
    this.#events.onNotice(null);
    this.#scene.clearHint();
    if (spot.type === "thread") {
      const { thread } = spot;
      if (chosen?.type === "thread" && chosen.id === thread.id)
        this.#choose(null);
      else this.#pick(thread);
    } else if (spot.type === "spool") {
      const { index } = spot;
      if (chosen?.type === "thread") this.#send(chosen.id, index);
      else if (chosen?.type === "spool" && chosen.index !== index) {
        const { board } = this.#level;
        const refusal = refusePour(board, this.#state, chosen.index, index);
        if (refusal) this.#refuse(refusal, index);
        else this.#play({ type: "pour", from: chosen.index, to: index });
      } else if (chosen) this.#choose(null);
      else this.#touch(index);
    } else if (spot.type === "hoop" && chosen?.type === "spool")
      this.#release(chosen.index);
    else this.#choose(null);
  }

  /** A thread on the table is chosen: next, a spool. */
  #pick(thread: Thread): void {
    const { board } = this.#level;
    if (isHeld(board, this.#state, thread)) {
      this.#choose(null);
      this.#refuse("held");
    } else if (thread.frayed.every(Boolean)) {
      this.#choose(null);
      this.#refuse("tie-first");
    } else {
      this.#choose({ type: "thread", id: thread.id });
      const free = board.eyelets.some((_, i) =>
        wayOut(board, this.#state, thread, i),
      );
      if (!free) this.#events.onNotice("blocked");
    }
  }

  /** A spool: off it goes if it is of one color, or its top thread is chosen. */
  #touch(index: number): void {
    const spool = this.#state.spools[index]!;
    if (!spool.length) return;
    if (spool.length === 1 && this.#release(index)) return;
    this.#choose({ type: "spool", index });
  }

  /** Sends a thread to a spool by the shortest way. */
  #send(id: number, spool: number): void {
    const { board } = this.#level;
    const thread = this.#state.threads.find((t) => t.id === id)!;
    const refusal = refusePull(board, this.#state, thread, spool);
    const way = refusal ? null : wayOut(board, this.#state, thread, spool);
    if (way) this.#play({ type: "pull", thread: id, spool, way });
    else this.#refuse(refusal ?? "blocked", spool);
  }
}
