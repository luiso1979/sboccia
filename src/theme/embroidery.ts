import type { Color } from "../rules/types.ts";
import {
  BRASS,
  DYES,
  INK,
  STRETCHED,
  withAlpha,
  WOOD,
  IVORY,
} from "./palette.ts";
import type { Point, Track } from "./shapes.ts";

/*
 * Everything on the cloth except the flower. Sizes are those of the drawings
 * the look was chosen on, a phone 390 px wide; `scale` brings them to others.
 */

export type Ctx = CanvasRenderingContext2D;

const TURN = Math.PI * 2;

export const CORD = 15;
/** Radius of the corners of a thread, for cells of 48. */
export const CORNER = 20;

/** The weave, a light pattern repeated every four pixels. */
export function weave(ctx: Ctx, scale: number): CanvasPattern | null {
  const size = 4;
  const tile = document.createElement("canvas");
  tile.width = tile.height = size * scale;
  const t = tile.getContext("2d")!;
  t.scale(scale, scale);
  t.lineWidth = 0.8;
  t.strokeStyle = "rgba(255,255,255,.13)";
  t.beginPath();
  t.moveTo(0, 1);
  t.lineTo(4, 1);
  t.moveTo(0, 3);
  t.lineTo(4, 3);
  t.stroke();
  t.strokeStyle = withAlpha(INK, 0.05);
  t.beginPath();
  t.moveTo(1, 0);
  t.lineTo(1, 4);
  t.moveTo(3, 0);
  t.lineTo(3, 4);
  t.stroke();
  const pattern = ctx.createPattern(tile, "repeat");
  pattern?.setTransform(new DOMMatrix().scale(1 / scale));
  return pattern;
}

/** How far the wood reaches beyond the middle of the hoop's rim. */
export const RIM = 13;
/** And the screw that closes it, above the rim. */
export const CLAMP = 10;

/** Wooden hoop around the origin, `radius` to the middle of the rim. */
export function drawHoop(
  ctx: Ctx,
  radius: number,
  seats: number,
  scale: number,
  density: number,
): void {
  const outer = radius + RIM * scale;
  const inner = radius - 12 * scale;
  const ring = (r: number, width: number, style: string): void => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TURN);
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.stroke();
  };
  // shadows are measured in real pixels, whatever the scale
  ctx.save();
  ctx.shadowColor = withAlpha(INK, 0.38);
  ctx.shadowBlur = 15 * scale * density;
  ctx.shadowOffsetY = 7 * scale * density;
  ring(radius, 25 * scale, WOOD.base);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, inner + 2 * scale, 0, TURN);
  ctx.fillStyle = STRETCHED;
  ctx.fill();
  const pattern = weave(ctx, density);
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fill();
  }
  const hollow = ctx.createRadialGradient(
    0,
    -inner * 0.08,
    inner * 0.8,
    0,
    -inner * 0.08,
    inner * 1.06,
  );
  hollow.addColorStop(0, withAlpha(INK, 0));
  hollow.addColorStop(1, withAlpha(INK, 0.2));
  ctx.fillStyle = hollow;
  ctx.fill();

  ctx.save();
  ctx.translate(0, -outer);
  ctx.scale(scale, scale);
  const plate = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    style: string,
  ): void => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = style;
    ctx.fill();
  };
  plate(-17, -9, 13, 14, 2.5, BRASS.base);
  plate(4, -9, 13, 14, 2.5, BRASS.base);
  plate(-23, -5.4, 46, 4.6, 2.3, BRASS.dark);
  plate(21, -8, 6.5, 10, 1.8, BRASS.base);
  ctx.restore();

  ring(radius, 25 * scale, WOOD.base);
  ring(radius, 18.5 * scale, WOOD.dark);
  ring(radius + 0.7 * scale, 16.6 * scale, WOOD.groove);
  ring(radius + 12.4 * scale, scale, WOOD.light);
  ring(inner, 0.9 * scale, withAlpha(WOOD.line, 0.5));
  ctx.fillStyle = withAlpha(WOOD.line, 0.75);
  for (let k = 0; k < seats; k++) {
    const a = ((k + 0.5) / seats) * TURN - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(radius * Math.cos(a), radius * Math.sin(a), 1.5 * scale, 0, TURN);
    ctx.fill();
  }
}

export interface CordLook {
  readonly color: Color;
  readonly width: number;
  /** Where the twist starts, so that it travels with the thread. */
  readonly phase?: number;
  readonly shadow?: number;
  /** 0 covered by a veil, 1 its own color. */
  readonly unveiled?: number;
}

const VEIL = { base: "#9DAFB9", dark: "#7C919D", light: "#C9D6DC" };

/** A twisted cord along a stretch of a track. */
export function drawCord(
  ctx: Ctx,
  track: Track,
  from: number,
  to: number,
  { color, width, phase = from, shadow = 1, unveiled = 1 }: CordLook,
): void {
  if (to < from) return;
  const path = track.cut(from, to);
  const unit = width / CORD;
  const half = width / 2 - 0.7 * unit;
  const lean = 2.6 * unit;
  const step = 4 * unit;
  const dark = new Path2D();
  const light = new Path2D();
  const first = phase + Math.ceil((from - phase) / step) * step;
  for (let s = first; s <= to; s += step) {
    const { x, y, tx, ty } = track.at(s);
    const point = (across: number, along: number): [number, number] => [
      x - ty * across + tx * along,
      y + tx * across + ty * along,
    ];
    dark.moveTo(...point(-half, -lean));
    dark.lineTo(...point(half, lean));
    light.moveTo(...point(-half * 0.62, -lean * 0.62 + 1.7 * unit));
    light.lineTo(...point(half * 0.35, lean * 0.35 + 1.7 * unit));
  }
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (shadow > 0) {
    ctx.save();
    ctx.translate(0.5 * unit * shadow, 2.6 * unit * shadow);
    ctx.strokeStyle = withAlpha(INK, 0.22);
    ctx.lineWidth = width;
    ctx.stroke(path);
    ctx.restore();
  }
  const paint = (dye: (typeof DYES)[number]): void => {
    ctx.strokeStyle = dye.base;
    ctx.lineWidth = width;
    ctx.stroke(path);
    ctx.strokeStyle = withAlpha(dye.dark, 0.42);
    ctx.lineWidth = unit;
    ctx.stroke(dark);
    ctx.strokeStyle = withAlpha(dye.light, 0.6);
    ctx.lineWidth = 1.1 * unit;
    ctx.stroke(light);
  };
  if (unveiled < 1) paint(VEIL);
  if (unveiled > 0) {
    ctx.globalAlpha *= unveiled;
    paint(DYES[color]!);
  }
  ctx.restore();
}

/** Loose fibers past the end of a thread; `angle` points outwards. */
export function drawFray(
  ctx: Ctx,
  { x, y }: Point,
  angle: number,
  color: Color,
  width: number,
  unveiled = 1,
): void {
  const dye = unveiled < 0.5 ? VEIL : DYES[color]!;
  const unit = width / CORD;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(unit, unit);
  ctx.lineCap = "round";
  const fibers = [
    [-0.62, 12, -6],
    [-0.34, 16, -3],
    [-0.08, 14, 2],
    [0.2, 17, 1],
    [0.45, 13, 5],
    [0.7, 11, 4],
  ] as const;
  for (const pass of [0, 1] as const) {
    fibers.forEach(([side, length, bend], i) => {
      ctx.beginPath();
      ctx.moveTo(1, side * 7);
      ctx.quadraticCurveTo(
        length * 0.6,
        side * 8 + bend * 0.2,
        length,
        side * 13 + bend * 0.5,
      );
      ctx.lineWidth = pass ? 1.9 : 3.6;
      ctx.strokeStyle = pass
        ? i % 3 === 1
          ? dye.light
          : i % 3 === 2
            ? dye.dark
            : dye.base
        : withAlpha(INK, 0.16);
      ctx.stroke();
    });
  }
  ctx.restore();
}

/** Four holes and a cross of thread. */
export function drawButton(
  ctx: Ctx,
  { x, y }: Point,
  color: Color,
  scale: number,
): void {
  const dye = DYES[color]!;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const disc = (r: number, style: string, dy = 0): void => {
    ctx.beginPath();
    ctx.arc(0, dy, r, 0, TURN);
    ctx.fillStyle = style;
    ctx.fill();
  };
  disc(14.5, withAlpha(INK, 0.28), 2.6);
  disc(14.5, dye.dark);
  disc(13.6, dye.base, -0.7);
  ctx.beginPath();
  ctx.arc(0, -0.4, 9.6, 0, TURN);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = withAlpha(dye.dark, 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -0.7, 12.4, Math.PI * 1.08, Math.PI * 1.62);
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.strokeStyle = withAlpha(dye.light, 0.9);
  ctx.stroke();
  for (const [dx, dy] of [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ] as const) {
    ctx.beginPath();
    ctx.arc(dx, dy, 1.9, 0, TURN);
    ctx.fillStyle = dye.dark;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-3, -3);
  ctx.lineTo(3, 3);
  ctx.moveTo(3, -3);
  ctx.lineTo(-3, 3);
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = color === IVORY ? INK : DYES[IVORY]!.base;
  ctx.stroke();
  ctx.restore();
}

/** Height of a turn of thread and half width of the spool. */
export const TURN_HEIGHT = 5;
export const SPOOL_HALF = 29;
export const FLANGE = 7;

export interface Layer {
  readonly color: Color;
  /** Turns, whole or not. */
  readonly turns: number;
}

/** A spool standing on the origin. */
export function drawSpool(
  ctx: Ctx,
  layers: readonly Layer[],
  turns: number,
  scale: number,
): void {
  const height = turns * TURN_HEIGHT;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.ellipse(0, FLANGE, 31, 4, 0, 0, TURN);
  ctx.fillStyle = withAlpha(INK, 0.2);
  ctx.fill();
  ctx.fillStyle = "#CDB48E";
  ctx.fillRect(-11, -height - 2, 22, height + 4);
  ctx.strokeStyle = withAlpha(WOOD.line, 0.25);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-5.5, -height);
  ctx.lineTo(-5.5, 0);
  ctx.moveTo(4, -height);
  ctx.lineTo(4, 0);
  ctx.stroke();

  let y = 0;
  ctx.lineCap = "round";
  for (const { color, turns: count } of layers) {
    const dye = DYES[color]!;
    const body = new Path2D();
    const seams = new Path2D();
    const shine = new Path2D();
    for (let k = 0; k < Math.ceil(count - 0.01); k++) {
      // the last turn is still going round
      const part = Math.min(1, count - k);
      const right = -22.6 + 45.2 * part;
      const top = y - (k + 1) * TURN_HEIGHT;
      body.moveTo(-22.6, top + 2.6);
      body.lineTo(right, top + 2.6);
      seams.moveTo(-23, top + 4.8);
      seams.lineTo(right + 0.4, top + 4.8);
      shine.moveTo(-21, top + 1.7);
      shine.quadraticCurveTo(
        (right - 21) / 2,
        top + 2.6,
        right - 1.6,
        top + 1.7,
      );
    }
    ctx.lineWidth = 4.9;
    ctx.strokeStyle = dye.base;
    ctx.stroke(body);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = withAlpha(dye.dark, 0.75);
    ctx.stroke(seams);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = withAlpha(dye.light, 0.6);
    ctx.stroke(shine);
    y -= count * TURN_HEIGHT;
  }

  ctx.fillStyle = WOOD.base;
  for (const top of [0, -height - FLANGE - 1]) {
    ctx.beginPath();
    ctx.roundRect(-SPOOL_HALF, top, SPOOL_HALF * 2, FLANGE, FLANGE / 2);
    ctx.fill();
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#F3E4CC";
  ctx.beginPath();
  for (const top of [0, -height - FLANGE - 1]) {
    ctx.moveTo(-26, top + 1.2);
    ctx.lineTo(26, top + 1.2);
  }
  ctx.stroke();
  ctx.restore();
}

/** A stitched hole; in a color when only that color may pass. */
export function drawEyelet(ctx: Ctx, color: Color | null, scale: number): void {
  const dye = DYES[color ?? IVORY]!;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  const rays = (from: number, to: number, count: number): Path2D => {
    const path = new Path2D();
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TURN;
      path.moveTo(from * Math.cos(a), from * Math.sin(a));
      path.lineTo(to * Math.cos(a), to * Math.sin(a));
    }
    return path;
  };
  if (color !== null) {
    // wider than the plain ones, to be told apart by shape too
    const petals = rays(9, 14.5, 12);
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = dye.base;
    ctx.stroke(petals);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = withAlpha(dye.light, 0.75);
    ctx.stroke(petals);
  }
  const stitches = rays(4.6, 9, 18);
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TURN);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = DYES[IVORY]!.base;
  ctx.stroke(stitches);
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = withAlpha(DYES[IVORY]!.dark, 0.5);
  ctx.stroke(stitches);
  ctx.restore();
}

/** The dark of the hole over the thread that goes in. */
export function drawHole(ctx: Ctx, scale: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, 5 * scale, 0, TURN);
  ctx.fillStyle = INK;
  ctx.fill();
}

/** Small crosses where the cloth is free. */
export function drawCrosses(
  ctx: Ctx,
  spots: readonly Point[],
  scale: number,
): void {
  const arm = 2.4 * scale;
  ctx.beginPath();
  for (const { x, y } of spots) {
    ctx.moveTo(x - arm, y - arm);
    ctx.lineTo(x + arm, y + arm);
    ctx.moveTo(x + arm, y - arm);
    ctx.lineTo(x - arm, y + arm);
  }
  ctx.lineCap = "round";
  ctx.lineWidth = 1.1 * scale;
  ctx.strokeStyle = withAlpha(INK, 0.26);
  ctx.stroke();
}

/** A needle with its point on the origin, coming from `angle`. */
export function drawNeedle(ctx: Ctx, angle: number, scale: number): void {
  ctx.save();
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-96, 3.4);
  ctx.lineTo(-4, 3.4);
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.strokeStyle = withAlpha(INK, 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-96, -2.7);
  ctx.bezierCurveTo(-66, -3, -26, -1.6, 0, 0);
  ctx.bezierCurveTo(-26, 1.6, -66, 3, -96, 2.7);
  ctx.bezierCurveTo(-100.5, 2.4, -100.5, -2.4, -96, -2.7);
  ctx.closePath();
  ctx.fillStyle = "#EDF1F3";
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "#8597A3";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-94, 0);
  ctx.lineTo(-83, 0);
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = "#6F8290";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-78, -0.9);
  ctx.lineTo(-16, -0.9);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.restore();
}
