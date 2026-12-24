import type { Board, Cell, Color, Thread } from "../rules/types.ts";
import {
  CORD,
  CORNER,
  drawButton,
  drawCord,
  drawCrosses,
  drawEyelet,
  drawFray,
  drawNeedle,
  drawSpool,
  FLANGE,
  SPOOL_HALF,
  TURN_HEIGHT,
  type Layer,
} from "../theme/embroidery.ts";
import { INK, withAlpha } from "../theme/palette.ts";
import { curve, Track, type Point } from "../theme/shapes.ts";
import { canvasIn, cleared, fit } from "./canvas.ts";
import type { Flight } from "./hoop.ts";
import { centerOf, type Layout } from "./layout.ts";
import { clamp, easeInOut, lerp } from "./stage.ts";

/** A thread on the table as it is drawn. */
export interface Cord {
  thread: Thread;
  /** From the tail to the head, and beyond if it is on its way out. */
  track: Track;
  /** Places of tail and head among the points of the track. */
  tail: number;
  head: number;
  frayed: readonly [tail: boolean, head: boolean];
  /** 0 under the veil, 1 in its color. */
  unveiled: number;
  /** The button: 0 sewn, 1 gone. */
  popped: number;
}

export type Selection =
  | { readonly type: "thread"; readonly id: number }
  | { readonly type: "spool"; readonly index: number }
  | null;

/** Where the finger could let go. */
export interface Target {
  readonly spools: readonly number[];
  readonly ends?: readonly Cell[];
}

type Ctx = CanvasRenderingContext2D;

/** Spools, table and whatever flies between them and the hoop. */
export class FrontView {
  readonly #board: Board;
  readonly #back: HTMLCanvasElement;
  readonly #front: HTMLCanvasElement;
  #layout!: Layout;

  readonly cords = new Map<number, Cord>();
  spools: (readonly Layer[])[] = [];
  /** How much each spool is pressed, or shaken. */
  readonly nudges: { press: number; shake: number }[];
  readonly flights = new Map<
    string,
    Flight & { color: Color; width: number }
  >();
  /** Cells without a thread. */
  free: readonly Cell[] = [];
  selection: Selection = null;
  target: Target = { spools: [] };
  /** The thread in hand. */
  held: number | null = null;
  /** The top thread of a spool, pulled towards the finger. */
  loose: { readonly spool: number; readonly to: Point } | null = null;
  /** The way shown by the needle, and for how long it has been. */
  hint: { readonly track: Track; t: number } | null = null;

  constructor(root: HTMLElement, board: Board) {
    this.#board = board;
    this.nudges = board.spools.map(() => ({ press: 0, shake: 0 }));
    this.#back = canvasIn(root, "scene-back");
    this.#front = canvasIn(root, "scene-front");
  }

  resize(layout: Layout, density: number): void {
    this.#layout = layout;
    const { width, height, eyelets, scale } = layout;
    fit(this.#front, width, height, density);
    const back = fit(this.#back, width, height, density);
    eyelets.forEach(({ x, y }, i) => {
      back.save();
      back.translate(x, y);
      drawEyelet(back, this.#board.eyelets[i]!.color, scale);
      back.restore();
    });
  }

  // ------------------------------------------------------------------ ways

  /** A line on the table, and on to an eyelet if there is one. */
  along(cells: readonly Cell[], eyelet?: number): Track {
    const points = cells.map((cell) => centerOf(this.#layout, cell));
    if (eyelet !== undefined) points.push(this.#layout.eyelets[eyelet]!);
    return Track.through(points, CORNER * this.#layout.scale);
  }

  /** Top of the thread on a spool, given how many turns there are. */
  #topOf(spool: number, turns: number): Point {
    const { x, y } = this.#layout.spools[spool]!;
    return { x, y: y - turns * TURN_HEIGHT * this.#layout.spoolScale };
  }

  /** From the top of a spool up to the hoop. */
  up(spool: number, turns: number, to: Point): Track {
    const from = this.#topOf(spool, turns);
    const lift = Math.max(24, (from.y - to.y) * 0.5);
    return Track.through(
      curve(
        from,
        { x: from.x, y: from.y - lift },
        { x: to.x, y: to.y + lift },
        to,
      ),
    );
  }

  /** From the side of a spool to the side of another, up in the air. */
  over(from: number, to: number): Track {
    const { spoolScale } = this.#layout;
    const a = this.#topOf(from, turnsIn(this.spools[from]!));
    const b = this.#topOf(to, turnsIn(this.spools[to]!));
    const side = Math.sign(b.x - a.x) * 20 * spoolScale;
    const start = { x: a.x + side, y: a.y + 3 * spoolScale };
    const end = { x: b.x - side, y: b.y };
    const full = this.#board.spoolTurns;
    const roof =
      Math.min(this.#topOf(from, full).y, this.#topOf(to, full).y) -
      26 * spoolScale;
    return Track.through(
      curve(
        start,
        { x: start.x + side * 0.9, y: roof },
        { x: end.x - side * 0.9, y: roof },
        end,
      ),
    );
  }

  /** Shows a thread in the air, or no longer does. */
  fly(
    name: string,
    color: Color,
    size: "stitch" | "thread",
    flight: Flight | null,
  ): void {
    if (flight && flight.to > flight.from) {
      const width = (size === "stitch" ? 3.6 : 6.4) * this.#layout.scale;
      this.flights.set(name, { ...flight, color, width });
    } else this.flights.delete(name);
  }

  // --------------------------------------------------------------- drawing

  draw(): void {
    const ctx = cleared(this.#front);
    drawCrosses(
      ctx,
      this.free.map((cell) => centerOf(this.#layout, cell)),
      this.#layout.scale,
    );
    this.#drawTarget(ctx);
    this.#layout.spools.forEach((_, i) => {
      this.#drawSpool(ctx, i);
    });
    const chosen =
      this.selection?.type === "thread" ? this.selection.id : this.held;
    for (const [id, cord] of this.cords)
      if (id !== chosen) this.#drawCord(ctx, cord, false);
    const lifted = chosen === null ? undefined : this.cords.get(chosen);
    if (lifted) this.#drawCord(ctx, lifted, true);
    this.#drawLoose(ctx);
    for (const { track, from, to, color, width } of this.flights.values())
      drawCord(ctx, track, from, to, { color, width, phase: to });
    this.#drawHint(ctx);
  }

  #drawSpool(ctx: Ctx, i: number): void {
    const { scale, spoolScale, spools } = this.#layout;
    const { x, y } = spools[i]!;
    const { press, shake } = this.nudges[i]!;
    const layers = this.spools[i]!;
    ctx.save();
    ctx.translate(x + shake * 5 * scale, y + press * 1.5 * scale);
    drawSpool(ctx, layers, this.#board.spoolTurns, spoolScale);
    const top = layers.at(-1);
    if (top && this.selection?.type === "spool" && this.selection.index === i) {
      // running stitches around the thread that would go
      const height = top.turns * TURN_HEIGHT + 5;
      const base = turnsIn(layers) * TURN_HEIGHT + 3;
      ctx.scale(spoolScale, spoolScale);
      ctx.beginPath();
      ctx.roundRect(0.5 - SPOOL_HALF, -base, 57, height, 6);
      ctx.setLineDash([5, 4]);
      ctx.lineCap = "round";
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawCord(ctx: Ctx, cord: Cord, isLifted: boolean): void {
    const { track, thread, unveiled, popped } = cord;
    if (cord.tail >= cord.head) return;
    const { scale } = this.#layout;
    const { color } = thread;
    const width = CORD * scale;
    const from = track.stop(cord.tail);
    const to = track.stop(cord.head);
    ctx.save();
    if (isLifted) ctx.translate(0, -3 * scale);
    cord.frayed.forEach((frayed, end) => {
      if (!frayed) return;
      const { x, y, tx, ty } = track.at(end ? to : from);
      const angle = Math.atan2(end ? ty : -ty, end ? tx : -tx);
      drawFray(ctx, { x, y }, angle, color, width, unveiled);
    });
    drawCord(ctx, track, from, to, {
      color,
      width,
      phase: from,
      unveiled,
      shadow: isLifted ? 2.2 : 1,
    });
    if (thread.button !== null && popped < 1) {
      const { x, y } = track.at(track.stop((cord.tail + cord.head) / 2));
      ctx.globalAlpha = 1 - popped;
      drawButton(
        ctx,
        { x, y: y - popped * 26 * scale },
        thread.button,
        scale * (1 + popped * 0.7),
      );
    }
    ctx.restore();
  }

  /** Running stitches around the places where the thread can go. */
  #drawTarget(ctx: Ctx): void {
    const { scale, spoolScale, spools } = this.#layout;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = 2 * scale;
    ctx.setLineDash([6 * scale, 5 * scale]);
    ctx.strokeStyle = withAlpha(INK, 0.6);
    const height = this.#board.spoolTurns * TURN_HEIGHT + FLANGE * 2 + 13;
    for (const i of this.target.spools) {
      ctx.save();
      ctx.translate(spools[i]!.x, spools[i]!.y);
      ctx.beginPath();
      ctx.roundRect(
        (-SPOOL_HALF - 7) * spoolScale,
        (FLANGE + 6 - height) * spoolScale,
        (SPOOL_HALF + 7) * 2 * spoolScale,
        height * spoolScale,
        11 * spoolScale,
      );
      ctx.stroke();
      ctx.restore();
    }
    for (const end of this.target.ends ?? []) {
      const { x, y } = centerOf(this.#layout, end);
      ctx.beginPath();
      ctx.arc(x, y, 17 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawLoose(ctx: Ctx): void {
    if (!this.loose) return;
    const { spool, to } = this.loose;
    const layers = this.spools[spool]!;
    const top = layers.at(-1);
    if (!top) return;
    const { scale, spoolScale } = this.#layout;
    const a = this.#topOf(spool, turnsIn(layers));
    const side = (to.x < a.x ? -1 : 1) * 20 * spoolScale;
    const from = { x: a.x + side, y: a.y + 3 * spoolScale };
    const roof = Math.min(from.y, to.y) - 24 * spoolScale;
    const track = Track.through(
      curve(
        from,
        { x: from.x + side, y: roof },
        { x: lerp(from.x, to.x, 0.7), y: roof },
        to,
      ),
    );
    drawCord(ctx, track, 0, track.length, {
      color: top.color,
      width: 8 * scale,
    });
  }

  /** The needle sews the way to go, over and over. */
  #drawHint(ctx: Ctx): void {
    if (!this.hint) return;
    const { track, t } = this.hint;
    const { scale } = this.#layout;
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lap = 900 + track.length * 2.4;
    const sewn = isStill ? 1 : easeInOut(clamp((t % (lap + 700)) / lap));
    const to = track.length * sewn;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = 2.4 * scale;
    ctx.setLineDash([7 * scale, 6.5 * scale]);
    ctx.strokeStyle = withAlpha(INK, 0.85);
    ctx.stroke(track.cut(0, to));
    ctx.setLineDash([]);
    const { x, y } = track.at(to);
    ctx.translate(x, y);
    // always from below, on the right: that is where the hand is
    drawNeedle(ctx, (-128 * Math.PI) / 180, scale);
    ctx.restore();
  }
}

const turnsIn = (layers: readonly Layer[]): number =>
  layers.reduce((sum, layer) => sum + layer.turns, 0);
