import type { Flower } from "../generator/flower.ts";
import { isHeld, isVeiled, turnsOn, wind } from "../rules/game.ts";
import { leadingEnd } from "../rules/table.ts";
import type {
  Board,
  Cell,
  Color,
  Move,
  State,
  Thread,
  Wound,
} from "../rules/types.ts";
import type { Layer } from "../theme/embroidery.ts";
import type { Track, Point } from "../theme/shapes.ts";
import { FrontView, type Cord, type Selection, type Target } from "./front.ts";
import type { Grip } from "./grip.ts";
import { HoopView, type Flight } from "./hoop.ts";
import { layoutFor, type Layout } from "./layout.ts";
import type { Sound } from "./sound.ts";
import { clamp, easeInOut, easeOut, lerp, Stage, type Act } from "./stage.ts";

type MoveOf<T extends Move["type"]> = Extract<Move, { type: T }>;

/**
 * Tells a game with pictures. The moves are already decided when they get here:
 * each becomes an act, that can be played forwards or, to undo, backwards.
 */
export class Scene {
  readonly #board: Board;
  readonly #flower: Flower;
  readonly #sound: Sound;
  readonly #root: HTMLElement;
  readonly #hoop: HoopView;
  readonly #front: FrontView;
  readonly #stage = new Stage(() => {
    this.#hoop.draw();
    this.#front.draw();
  });
  #state: State;
  #layout!: Layout;
  #grip: Grip | null = null;

  constructor(
    root: HTMLElement,
    board: Board,
    flower: Flower,
    state: State,
    sound: Sound,
  ) {
    this.#root = root;
    this.#board = board;
    this.#flower = flower;
    this.#state = state;
    this.#sound = sound;
    this.#hoop = new HoopView(root, board, flower);
    this.#front = new FrontView(root, board);
  }

  get layout(): Layout {
    return this.#layout;
  }

  destroy(): void {
    this.#stage.stop();
    this.#hoop.destroy();
    this.#root.replaceChildren();
  }

  resize(width: number, height: number, density: number): void {
    this.#stage.finish();
    this.#layout = layoutFor(this.#board, width, height);
    this.#hoop.resize(this.#layout, density);
    this.#front.resize(this.#layout, density);
    this.show(this.#state);
  }

  /** Shows a state as it is, without getting there. */
  show(state: State): void {
    this.#stage.finish();
    this.#state = state;
    this.#hoop.show(state.open, state.hoop);
    const front = this.#front;
    front.cords.clear();
    for (const thread of state.threads)
      front.cords.set(thread.id, this.#atRest(state, thread));
    front.spools = state.spools.map(layersOf);
    front.flights.clear();
    this.#open();
    this.#stage.redraw();
  }

  /** Puts the finished flower in a box and tells where it is. */
  present(
    box: { x: number; y: number; width: number; height: number },
    isSettled: boolean,
  ): Point & { radius: number } {
    return this.#hoop.present(box, isSettled);
  }

  #atRest(state: State, thread: Thread): Cord {
    return {
      thread,
      track: this.#front.along(thread.cells),
      tail: 0,
      head: thread.cells.length - 1,
      frayed: thread.frayed,
      unveiled: isVeiled(this.#board, state, thread) ? 0 : 1,
      popped: isHeld(this.#board, state, thread) ? 0 : 1,
    };
  }

  /** Empties the hands. */
  #open(): void {
    this.#grip = null;
    this.#front.held = null;
    this.#front.loose = null;
    this.#front.target = { spools: [] };
    this.#markFree();
  }

  #markFree(): void {
    const { cols, rows } = this.#board;
    const grip = this.#grip;
    const taken = new Set<number>();
    for (const { id, cells } of this.#state.threads)
      for (const [x, y] of id === grip?.thread.id ? grip.body : cells)
        taken.add(y * cols + x);
    this.#front.free = Array.from({ length: cols * rows }, (_, i) => i)
      .filter((i) => !taken.has(i))
      .map((i): Cell => [i % cols, Math.floor(i / cols)]);
  }

  // ---------------------------------------------------------------- moves

  /** Goes from one state to the next with the move that joins them. */
  perform(
    move: Move,
    before: State,
    after: State,
    opened: readonly number[],
    onOver: () => void,
  ): void {
    const grip = this.#grip;
    this.#state = after;
    this.#open();
    this.clearHint();
    const act = this.#actOf(move, before, grip);
    if (!opened.length) {
      this.#stage.start(then(act, onOver));
      return;
    }
    this.#stage.start(act);
    this.#stage.follow(then(this.#bloomAct(before, after, opened), onOver));
  }

  /** Goes back from `after` to `before`. */
  rewind(move: Move, before: State, after: State): void {
    this.show(after);
    this.#state = before;
    this.clearHint();
    const act = this.#actOf(move, before);
    if (move.type === "release")
      this.#stage.start(this.#returnAct(move, before, after));
    this.#stage.follow(
      then(act, () => {
        this.show(before);
      }),
      true,
    );
  }

  #actOf(move: Move, before: State, grip: Grip | null = null): Act {
    switch (move.type) {
      case "pull":
        return this.#pullAct(move, before, grip);
      case "slide":
      case "graft":
        return this.#walkAct(move, before, grip);
      case "pour":
        return this.#pourAct(move, before);
      case "release":
        return this.#releaseAct(move, before);
    }
  }

  /** The pieces shared by the two moves that walk on the table. */
  #walker(
    before: State,
    id: number,
    way: readonly Cell[],
    grip: Grip | null,
  ): {
    thread: Thread;
    cells: readonly Cell[];
    /** Where the head is, among the cells. */
    from: number;
    /** Puts the thread with its head at a place of a track. */
    put: (track: Track, head: number, limit?: number) => void;
  } {
    const { cords } = this.#front;
    const thread = before.threads.find((t) => t.id === id)!;
    const cord = cords.get(id) ?? this.#atRest(before, thread);
    const lead = grip?.lead ?? leadingEnd(thread, way)!;
    const body = lead ? thread.cells : [...thread.cells].reverse();
    const [first, last] = thread.frayed;
    const frayed: Cord["frayed"] = lead ? [first, last] : [last, first];
    return {
      thread,
      // from where the finger has left it, if it was in hand
      cells: grip?.cells.slice(0, grip.goal + 1) ?? [...body, ...way.slice(1)],
      from: grip?.head ?? body.length - 1,
      put: (track, head, limit = Infinity) => {
        cords.set(
          id,
          Object.assign(cord, {
            track,
            tail: head - (body.length - 1),
            head: Math.min(head, limit),
            frayed,
          }),
        );
      },
    };
  }

  #pullAct(move: MoveOf<"pull">, before: State, grip: Grip | null): Act {
    const { thread, cells, from, put } = this.#walker(
      before,
      move.thread,
      move.way,
      grip,
    );
    const { cords, spools } = this.#front;
    const { color } = thread;
    const count = thread.cells.length;
    const spool = before.spools[move.spool]!;
    const track = this.#front.along(cells, move.spool);
    // the eyelet comes after the last cell, and the whole thread goes in
    const door = cells.length;
    const end = door + count - 1;
    const duration = 160 + (end - from) * 36;
    return {
      duration,
      on: [`thread${thread.id}`, `spool${move.spool}`],
      cues: Array.from({ length: count }, (_, k) => {
        const place = door + (k * (count - 1)) / count;
        return {
          at: whenAt((place - from) / (end - from)) * duration,
          run: () => {
            this.#sound.turn(k);
          },
        };
      }),
      seek: (t) => {
        const head = lerp(from, end, easeInOut(t / duration));
        const length = clamp((head - door) / (count - 1)) * count;
        put(track, head, door);
        if (length === count) cords.delete(thread.id);
        spools[move.spool] = layersOf(
          length > 0 ? wind(spool, { color, length }) : spool,
        );
      },
      end: () => {
        this.#refresh();
      },
    };
  }

  /** A thread that goes somewhere else on the table, or ties to another. */
  #walkAct(
    move: MoveOf<"slide"> | MoveOf<"graft">,
    before: State,
    grip: Grip | null,
  ): Act {
    const { cords } = this.#front;
    const into =
      move.type === "graft"
        ? before.threads.find((t) => t.id === move.into)!
        : null;
    // the last cell of the way is the end it ties to
    const way = into ? move.way.slice(0, -1) : move.way;
    const { thread, cells, from, put } = this.#walker(
      before,
      move.thread,
      way,
      grip,
    );
    const track = this.#front.along(cells);
    const end = cells.length - 1;
    const duration = 90 + Math.abs(end - from) * 40;
    return {
      duration,
      on: [`thread${thread.id}`, ...(into ? [`thread${into.id}`] : [])],
      seek: (t) => {
        put(track, lerp(from, end, easeOut(t / duration)));
        if (into) cords.set(into.id, this.#atRest(before, into));
      },
      end: () => {
        cords.delete(thread.id);
        this.#refresh();
        if (into) this.#sound.tie();
      },
    };
  }

  #pourAct(move: MoveOf<"pour">, before: State): Act {
    const { spools } = this.#front;
    const source = before.spools[move.from]!;
    const target = before.spools[move.to]!;
    const { color, length } = source.at(-1)!;
    const reach = 170;
    const flow = reach + length * 34;
    const duration = flow + reach;
    return {
      duration,
      on: [`spool${move.from}`, `spool${move.to}`],
      cues: Array.from({ length }, (_, k) => ({
        at: reach + (flow * k) / length,
        run: () => {
          this.#sound.turn(k);
        },
      })),
      seek: (t) => {
        const left = length * (1 - clamp(t / flow));
        const wound = length * clamp((t - reach) / flow);
        const below = source.slice(0, -1);
        spools[move.from] = layersOf(
          left > 0 ? [...below, { color, length: left }] : below,
        );
        spools[move.to] = layersOf(
          wound > 0 ? wind(target, { color, length: wound }) : target,
        );
        const track = this.#front.over(move.from, move.to);
        this.#front.fly("pour", color, "thread", {
          track,
          from: track.length * easeInOut(clamp((t - flow) / reach)),
          to: track.length * easeInOut(clamp(t / reach)),
        });
      },
      end: () => {
        this.#refresh();
      },
    };
  }

  /** Where on the hoop a spool goes: after the thread of its color, if any. */
  #seatOf(
    { spool }: MoveOf<"release">,
    { spools, hoop }: State,
  ): { wound: Wound; index: number; offset: number } {
    const wound = spools[spool]![0]!;
    const same = hoop.findIndex((w) => w.color === wound.color);
    const index = same < 0 ? hoop.length : same;
    return { wound, index, offset: turnsOn(hoop.slice(0, index + 1)) };
  }

  /** From the spool to the hoop, which turns to wind the thread on. */
  #releaseAct(move: MoveOf<"release">, before: State): Act {
    const { wound, index, offset } = this.#seatOf(move, before);
    const { color, length } = wound;
    const hoop = this.#hoop;
    const align = 240;
    const reach = 150;
    const flow = 90 + length * 38;
    const duration = align + reach + flow;
    const seat = hoop.angleFor(offset);
    let from: number | null = null;
    return {
      duration,
      on: [`spool${move.spool}`, "hoop"],
      cues: [
        {
          at: align * 0.4,
          run: () => {
            this.#sound.release();
          },
        },
      ],
      seek: (t) => {
        // played backwards, the hoop is already in place
        from ??= t > 0 ? seat : hoop.take();
        // the free seat goes to the door, always turning the same way
        const spin = (((seat - from) % 360) + 360) % 360;
        const on = length * easeInOut(clamp((t - align - reach) / flow));
        hoop.turnTo(
          from +
            spin * easeInOut(clamp(t / (align + reach))) +
            hoop.angleFor(offset + on) -
            seat,
        );
        hoop.wind(withMore(before.hoop, index, { color, length: on }));

        const gone = easeInOut(clamp((t - align) / (reach + flow - 60)));
        const left = length * (1 - gone);
        this.#front.spools[move.spool] =
          left > 0.01 ? [{ color, turns: left }] : [];
        const track = this.#front.up(move.spool, left, hoop.door);
        this.#front.fly("release", color, "thread", {
          track,
          from: track.length * clamp((t - duration + 70) / 70),
          to: track.length * easeInOut(clamp((t - align) / reach)),
        });
      },
      end: () => {
        hoop.turnLazily();
      },
    };
  }

  /** The hoop gives its threads to the petals, one stitch at a time. */
  #bloomAct(before: State, after: State, opened: readonly number[]): Act {
    const petals = opened.map((id) => this.#board.petals[id]!);
    const pace = opened.length > 14 ? 58 : opened.length > 7 ? 74 : 92;
    const travel = 190;
    const grow = 240;
    const duration = (opened.length - 1) * pace + travel + grow;
    const isFreed = (thread: Thread): boolean =>
      isHeld(this.#board, before, thread) &&
      !isHeld(this.#board, after, thread);
    const full = new Set<number>();
    // what is on the hoop when the act starts
    let arcs: readonly Wound[] | null = null;
    return {
      duration,
      on: ["hoop", "flower"],
      cues: petals.map((_, i) => ({
        at: i * pace + travel,
        run: () => {
          this.#sound.petal(i);
        },
      })),
      seek: (t) => {
        arcs ??= this.#hoop.arcs;
        const used = new Map<Color, number>();
        const growing = new Map<number, number>();
        const filled: number[] = [];
        petals.forEach((petal, i) => {
          const { id, color } = petal;
          const since = t - i * pace;
          const name = `petal${id}`;
          const isFlying = since > 0 && since < travel + grow / 2;
          const flight: Flight | null = isFlying
            ? this.#hoop.stitch(petal, since / travel)
            : null;
          this.#front.fly(name, color, "stitch", flight);
          used.set(color, (used.get(color) ?? 0) + clamp(since / travel));
          if (since >= travel + grow) {
            if (!full.has(id)) filled.push(id);
            full.add(id);
          } else if (since > travel)
            growing.set(id, easeOut((since - travel) / grow));
        });
        if (filled.length) this.#hoop.set(filled, true);
        this.#hoop.grow(growing);
        this.#hoop.wind(
          arcs.map(({ color, length }) => ({
            color,
            length: length - (used.get(color) ?? 0),
          })),
        );
      },
      end: () => {
        const freed = after.threads.filter(isFreed);
        if (freed.length) this.#popButtons(freed);
        this.#refresh();
      },
    };
  }

  /** The petals give their thread back and the hoop gets ready to unwind. */
  #returnAct(move: MoveOf<"release">, before: State, after: State): Act {
    const { wound, index, offset } = this.#seatOf(move, before);
    const hoop = this.#hoop;
    const closed = after.open.flatMap((open, id) =>
      open && !before.open[id] ? [id] : [],
    );
    hoop.set(closed, false);
    hoop.wind(withMore(before.hoop, index, wound));
    const from = hoop.take();
    const spin = turnBetween(from, hoop.angleFor(offset + wound.length));
    const duration = 190;
    return {
      duration,
      on: ["hoop", "flower", `spool${move.spool}`],
      seek: (t) => {
        const left = 1 - t / duration;
        hoop.grow(new Map(left > 0 ? closed.map((id) => [id, left]) : []));
        hoop.turnTo(from + spin * easeInOut(t / duration));
      },
    };
  }

  /** The flower is complete: a breath from the heart to the edge. */
  celebrate(onOver: () => void): void {
    const beat = 85;
    const breath = 520;
    const last = (this.#flower.whorls.length - 1) * beat;
    this.#stage.follow({
      duration: last + breath + 260,
      on: ["hoop", "flower"],
      cues: [
        {
          at: 0,
          run: () => {
            this.#sound.bloom();
          },
        },
      ],
      seek: (t) => {
        this.#hoop.swell(
          (whorl) =>
            1 + 0.045 * Math.sin(clamp((t - whorl * beat) / breath) * Math.PI),
        );
      },
      end: onOver,
    });
  }

  #popButtons(threads: readonly Thread[]): void {
    const duration = 420;
    this.#stage.start({
      duration,
      on: ["buttons"],
      cues: [
        {
          at: 0,
          run: () => {
            this.#sound.pop();
          },
        },
      ],
      seek: (t) => {
        for (const { id } of threads) {
          const cord = this.#front.cords.get(id);
          if (cord) cord.popped = t / duration;
        }
      },
    });
  }

  /** After a move, what the other threads can do may have changed. */
  #refresh(): void {
    // later moves may have been made already: they count too
    const state = this.#state;
    const { cords } = this.#front;
    for (const thread of state.threads) {
      if (this.#grip?.thread.id === thread.id) continue;
      const known = cords.get(thread.id);
      const rest = this.#atRest(state, thread);
      const cord = known?.thread === thread ? known : rest;
      cords.set(thread.id, cord);
      if (!known) continue;
      // the button is popped by an act of its own
      cord.popped = known.popped;
      cord.unveiled = Math.min(known.unveiled, rest.unveiled);
      if (cord.unveiled < rest.unveiled) this.#unveil(cord);
    }
  }

  #unveil(cord: Cord): void {
    const duration = 420;
    this.#stage.start({
      duration,
      on: [`veil${cord.thread.id}`],
      seek: (t) => {
        cord.unveiled = Math.max(cord.unveiled, easeOut(t / duration));
      },
    });
  }

  // ---------------------------------------------------------------- hands

  /** A thread is in hand: it runs after the finger until it is let go. */
  hold(grip: Grip): void {
    this.#grip = grip;
    this.#front.held = grip.thread.id;
    this.clearHint();
    const { put } = this.#walker(
      this.#state,
      grip.thread.id,
      [grip.cells[grip.goal]!],
      grip,
    );
    this.#stage.tick((elapsed) => {
      if (this.#grip !== grip) return false;
      grip.step(elapsed);
      put(this.#front.along(grip.cells), grip.head);
      this.#markFree();
      return true;
    });
  }

  /** Whatever was in hand goes back where it was. */
  letGo(): void {
    const thread = this.#grip?.thread;
    if (thread)
      this.#front.cords.set(thread.id, this.#atRest(this.#state, thread));
    this.#open();
    this.#stage.redraw();
  }

  /** A thread pulled off the top of a spool, following the finger. */
  dangle(spool: number, to: Point): void {
    this.#front.loose = { spool, to };
    this.#stage.redraw();
  }

  select(selection: Selection, target: Target): void {
    this.#front.selection = selection;
    this.aimAt(target);
  }

  aimAt(target: Target): void {
    this.#front.target = target;
    this.#stage.redraw();
  }

  press(spool: number, isPressed: boolean): void {
    this.#front.nudges[spool]!.press = isPressed ? 1 : 0;
    this.#stage.redraw();
  }

  /** No, not like that. */
  refuse(spool: number | null): void {
    this.#sound.refuse();
    if (spool === null) return;
    const nudge = this.#front.nudges[spool]!;
    const duration = 320;
    this.#stage.start({
      duration,
      on: [`shake${spool}`],
      seek: (t) => {
        const left = 1 - t / duration;
        nudge.shake = Math.sin(left * Math.PI * 5) * left;
      },
    });
  }

  /** A needle shows the move. */
  suggest(move: Move): void {
    const front = this.#front;
    const wayOf = (): Track => {
      switch (move.type) {
        case "pour":
          return front.over(move.from, move.to);
        case "release":
          return front.up(
            move.spool,
            turnsOn(this.#state.spools[move.spool]!),
            this.#hoop.door,
          );
        case "pull":
          return front.along(move.way, move.spool);
        default:
          return front.along(move.way);
      }
    };
    const hint = { track: wayOf(), t: 0 };
    front.hint = hint;
    this.#stage.tick((elapsed) => {
      hint.t += elapsed;
      return front.hint === hint;
    });
  }

  clearHint(): void {
    this.#front.hint = null;
    this.#stage.redraw();
  }
}

const layersOf = (spool: readonly Wound[]): Layer[] =>
  spool.map(({ color, length }) => ({ color, turns: length }));

/** The threads of the hoop with some more at one of them, or after the last. */
const withMore = (
  hoop: readonly Wound[],
  index: number,
  more: Wound,
): Wound[] =>
  index < hoop.length
    ? hoop.map((w, i) =>
        i === index ? { ...w, length: w.length + more.length } : w,
      )
    : [...hoop, more];

/** The short way from an angle to another, in degrees. */
const turnBetween = (from: number, to: number): number =>
  ((((to - from) % 360) + 540) % 360) - 180;

/** When easeInOut gets to a point of the way. */
const whenAt = (place: number): number => {
  const p = clamp(place);
  return p < 0.5 ? Math.sqrt(p / 2) : 1 - Math.sqrt((1 - p) / 2);
};

const then = (act: Act, next: () => void): Act => ({
  ...act,
  end: () => {
    act.end?.();
    next();
  },
});
