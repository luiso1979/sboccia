import type { Whorl } from "../generator/flower.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A petal along the x axis, as canvas path data. */
export function petalOutline({
  shape,
  from,
  to,
  width,
}: Pick<Whorl, "shape" | "from" | "to" | "width">): Path2D {
  const path = new Path2D();
  const h = width / 2;
  if (shape === "pearl") {
    path.ellipse((from + to) / 2, 0, (to - from) / 2, h, 0, 0, Math.PI * 2);
    return path;
  }
  path.moveTo(from, 0);
  const length = to - from;
  if (shape === "almond") {
    for (const side of [-1, 1] as const) {
      const y = side * h * 1.12;
      if (side < 0)
        path.bezierCurveTo(
          from + length * 0.28,
          y,
          to - length * 0.36,
          y,
          to,
          0,
        );
      else
        path.bezierCurveTo(
          to - length * 0.36,
          y,
          from + length * 0.28,
          y,
          from,
          0,
        );
    }
  } else {
    const k = 0.5523;
    const tip = h * (shape === "soft" ? 1.25 : 1);
    const body = Math.max(to - tip, from + length * 0.3);
    const rise = body - from;
    const cap = to - body;
    path.bezierCurveTo(
      from + rise * 0.3,
      -h * 0.42,
      body - rise * 0.42,
      -h,
      body,
      -h,
    );
    path.bezierCurveTo(body + cap * k, -h, to, -h * k, to, 0);
    path.bezierCurveTo(to, h * k, body + cap * k, h, body, h);
    path.bezierCurveTo(
      body - rise * 0.42,
      h,
      from + rise * 0.3,
      h * 0.42,
      from,
      0,
    );
  }
  path.closePath();
  return path;
}

interface Piece {
  readonly start: number;
  readonly length: number;
  readonly from: Point;
  readonly to: Point;
  /** Arc of a rounded corner; a straight line without it. */
  readonly arc?: {
    readonly center: Point;
    readonly radius: number;
    readonly angle: number;
    readonly turn: 1 | -1;
  };
}

export interface Spot extends Point {
  /** Direction of travel. */
  readonly tx: number;
  readonly ty: number;
}

const LINE = 0;

/** A path that can be measured and cut, for threads that move along it. */
export class Track {
  readonly length: number;
  /** How far along the points it was made from are. */
  readonly #stops: readonly number[];
  readonly #pieces: readonly Piece[];

  private constructor(pieces: readonly Piece[], stops: readonly number[]) {
    this.#pieces = pieces;
    this.#stops = stops;
    const last = pieces[pieces.length - 1]!;
    this.length = last.start + last.length;
  }

  /** A broken line with its corners rounded. */
  static through(points: readonly Point[], radius = LINE): Track {
    const pieces: Piece[] = [];
    const stops = [0];
    let cursor = points[0]!;
    let start = 0;
    const far = (to: Point): number =>
      Math.hypot(to.x - cursor.x, to.y - cursor.y);
    const line = (to: Point): void => {
      const length = far(to);
      if (length === 0) return;
      pieces.push({ start, length, from: cursor, to });
      start += length;
      cursor = to;
    };
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
      if (radius === LINE) {
        line(b);
        stops.push(start);
        continue;
      }
      const inLength = Math.hypot(a.x - b.x, a.y - b.y);
      const outLength = Math.hypot(c.x - b.x, c.y - b.y);
      const back = { x: (a.x - b.x) / inLength, y: (a.y - b.y) / inLength };
      const ahead = { x: (c.x - b.x) / outLength, y: (c.y - b.y) / outLength };
      const cross = back.x * ahead.y - back.y * ahead.x;
      // straight on, or straight back
      if (Math.abs(cross) < 1e-6) {
        if (back.x * ahead.x + back.y * ahead.y > 0) line(b);
        stops.push(start + far(b));
        continue;
      }
      const r = Math.min(radius, inLength / 2, outLength / 2);
      line({ x: b.x + back.x * r, y: b.y + back.y * r });
      const center = {
        x: cursor.x + ahead.x * r,
        y: cursor.y + ahead.y * r,
      };
      const turn = cross > 0 ? -1 : 1;
      const angle = Math.atan2(cursor.y - center.y, cursor.x - center.x);
      const length = (r * Math.PI) / 2;
      const to = { x: b.x + ahead.x * r, y: b.y + ahead.y * r };
      pieces.push({
        start,
        length,
        from: cursor,
        to,
        arc: { center, radius: r, angle, turn },
      });
      stops.push(start + length / 2);
      start += length;
      cursor = to;
    }
    line(points[points.length - 1]!);
    stops.push(start);
    if (!pieces.length)
      pieces.push({ start: 0, length: 0, from: cursor, to: cursor });
    return new Track(pieces, stops);
  }

  /** A stretch of a circle around the origin, between two angles in radians. */
  static around(radius: number, from: number, to: number): Track {
    const center = { x: 0, y: 0 };
    const at = (a: number): Point => ({
      x: radius * Math.cos(a),
      y: radius * Math.sin(a),
    });
    const length = Math.abs(to - from) * radius;
    return new Track(
      [
        {
          start: 0,
          length,
          from: at(from),
          to: at(to),
          arc: { center, radius, angle: from, turn: to < from ? -1 : 1 },
        },
      ],
      [0, length],
    );
  }

  /** Distance of a point by its place in the list, whole or in between. */
  stop(index: number): number {
    const i = Math.min(Math.max(index, 0), this.#stops.length - 1);
    const low = Math.floor(i);
    const a = this.#stops[low]!;
    return a + ((this.#stops[low + 1] ?? a) - a) * (i - low);
  }

  #pieceAt(distance: number): Piece {
    let low = 0;
    let high = this.#pieces.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.#pieces[middle]!.start <= distance) low = middle;
      else high = middle - 1;
    }
    return this.#pieces[low]!;
  }

  at(distance: number): Spot {
    const s = Math.min(Math.max(distance, 0), this.length);
    const piece = this.#pieceAt(s);
    const along = s - piece.start;
    if (piece.arc) {
      const { center, radius, angle, turn } = piece.arc;
      const a = angle + (turn * along) / radius;
      return {
        x: center.x + Math.cos(a) * radius,
        y: center.y + Math.sin(a) * radius,
        tx: -Math.sin(a) * turn,
        ty: Math.cos(a) * turn,
      };
    }
    const { from, to, length } = piece;
    if (length === 0) return { ...from, tx: 1, ty: 0 };
    const tx = (to.x - from.x) / length;
    const ty = (to.y - from.y) / length;
    return { x: from.x + tx * along, y: from.y + ty * along, tx, ty };
  }

  /** The stretch between two distances. */
  cut(from: number, to: number): Path2D {
    const path = new Path2D();
    const first = this.at(from);
    path.moveTo(first.x, first.y);
    // so short that only its round caps show
    if (to - from < 0.01) path.lineTo(first.x + 0.01, first.y);
    for (const { start, length, arc } of this.#pieces) {
      const end = start + length;
      if (end <= from || start >= to) continue;
      if (arc) {
        const { center, radius, angle, turn } = arc;
        const a = angle + (turn * Math.max(from - start, 0)) / radius;
        const b = angle + (turn * (Math.min(to, end) - start)) / radius;
        path.arc(center.x, center.y, radius, a, b, turn < 0);
      } else {
        const { x, y } = this.at(Math.min(to, end));
        path.lineTo(x, y);
      }
    }
    return path;
  }
}

/** Points along a cubic curve. */
export function curve(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  steps = 20,
): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    const [p, q, r, s] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return {
      x: p * a.x + q * b.x + r * c.x + s * d.x,
      y: p * a.y + q * b.y + r * c.y + s * d.y,
    };
  });
}
