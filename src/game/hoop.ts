import type { Flower } from "../generator/flower.ts";
import type { Board, Petal, Wound } from "../rules/types.ts";
import { drawFlower, LivingFlower } from "../theme/bloom.ts";
import { CLAMP, CORD, drawCord, drawHoop, RIM } from "../theme/embroidery.ts";
import { Track, type Point } from "../theme/shapes.ts";
import { canvasIn, cleared, fit } from "./canvas.ts";
import type { Layout } from "./layout.ts";
import { clamp, easeInOut, lerp } from "./stage.ts";

/** Milliseconds a turn takes when nothing happens. */
const LAZY_TURN = 48_000;
/** How big it gets when the flower is done, on the phone of the drawings. */
const ZOOM = 1.32;
/** Radius of the flower, of a hoop of 116. */
const FLOWER = 98 / 116;

/** A thread in the air, or a part of it. */
export interface Flight {
  readonly track: Track;
  readonly from: number;
  readonly to: number;
}

/** The hoop: the wood, the flower and the threads that go around it. */
export class HoopView {
  readonly #board: Board;
  readonly #flower: Flower;
  readonly #element: HTMLElement;
  readonly #wood: HTMLCanvasElement;
  readonly #petals: HTMLCanvasElement;
  readonly #ring: HTMLCanvasElement;
  #layout!: Layout;
  #density = 1;
  #half = 0;
  #living!: LivingFlower;

  /** Counterclockwise from the top of the ring, lengths in seats. */
  #arcs: readonly Wound[] = [];
  /** Petals on their way, from 0 to 1. */
  #growing: ReadonlyMap<number, number> = new Map();
  #swell: (whorl: number) => number = () => 1;
  #isRingStale = true;
  #isFlowerStale = true;

  /** Degrees; while the ring turns lazily, where it was when it started to. */
  #angle = 0;
  #lazy: Animation | null = null;

  constructor(root: HTMLElement, board: Board, flower: Flower) {
    this.#board = board;
    this.#flower = flower;
    this.#element = document.createElement("div");
    this.#element.className = "scene-hoop";
    root.append(this.#element);
    this.#wood = canvasIn(this.#element, "scene-wood");
    this.#petals = canvasIn(this.#element, "scene-petals");
    this.#ring = canvasIn(this.#element, "scene-ring");
  }

  destroy(): void {
    this.#lazy?.cancel();
  }

  resize(layout: Layout, density: number): void {
    const { hoop, scale } = layout;
    this.#layout = layout;
    this.#density = density;
    const half = Math.ceil(hoop.radius + (RIM + CLAMP + 16) * scale);
    this.#half = half;
    Object.assign(this.#element.style, {
      left: `${hoop.x - half}px`,
      top: `${hoop.y - half}px`,
      width: `${half * 2}px`,
      height: `${half * 2}px`,
    });
    this.#drawWood(density);
    for (const canvas of [this.#petals, this.#ring])
      fit(canvas, half * 2, half * 2, density).translate(half, half);
  }

  /** Shows the flower and the threads as they are. */
  show(open: readonly boolean[], arcs: readonly Wound[]): void {
    this.#living = new LivingFlower(
      this.#flower,
      this.#flowerRadius,
      this.#density,
      open,
    );
    this.#swell = () => 1;
    this.grow(new Map());
    this.wind(arcs);
    this.turnLazily();
  }

  get #flowerRadius(): number {
    return this.#layout.hoop.radius * FLOWER;
  }

  // ------------------------------------------------------------ the flower

  /** Petals that are now full, or empty again. */
  set(petals: readonly number[], open: boolean): void {
    this.#living.set(petals, open);
    this.#isFlowerStale = true;
  }

  grow(petals: ReadonlyMap<number, number>): void {
    this.#growing = petals;
    this.#isFlowerStale = true;
  }

  swell(size: (whorl: number) => number): void {
    this.#swell = size;
    this.#isFlowerStale = true;
  }

  /**
   * The way of one stitch from the nearest thread of its color, along the rim
   * and then in to the petal; `t` goes from 0 to 1 and a little over.
   */
  stitch({ angle, color, whorl }: Petal, t: number): Flight {
    const { hoop, scale } = this.#layout;
    const goal = ((angle - 90) * Math.PI) / 180;
    let turn = Infinity;
    let seat = 0;
    for (const arc of this.#arcs) {
      if (arc.color === color)
        for (let s = seat + 0.5; s <= seat + Math.max(arc.length, 1); s++) {
          const way = wrap(goal - this.#radians(s));
          if (Math.abs(way) < Math.abs(turn)) turn = way;
        }
      seat += arc.length;
    }
    if (turn === Infinity) turn = 0;
    const tip = this.#flower.whorls[whorl]!.to;
    const reach = (this.#flowerRadius / 100) * Math.max(tip, 4);
    const inner = hoop.radius - 16 * scale;
    const points = Array.from({ length: 25 }, (_, i): Point => {
      const u = i / 24;
      const a = goal - turn * (1 - easeInOut(clamp(u * 1.25)));
      const r =
        u < 0.2
          ? lerp(hoop.radius, inner, u / 0.2)
          : lerp(inner, reach, easeInOut(clamp((u - 0.45) / 0.55)));
      return { x: hoop.x + r * Math.cos(a), y: hoop.y + r * Math.sin(a) };
    });
    const track = Track.through(points);
    return {
      track,
      from: track.length * clamp(t - 0.55),
      to: track.length * clamp(t),
    };
  }

  // -------------------------------------------------------------- the ring

  get arcs(): readonly Wound[] {
    return this.#arcs;
  }

  /** Puts threads on the ring; those that are used up go. */
  wind(arcs: readonly Wound[]): void {
    this.#arcs = arcs.filter(({ length }) => length > 0.01);
    this.#isRingStale = true;
  }

  /** Where threads come in: the bottom of the ring. */
  get door(): Point {
    const { x, y, radius } = this.#layout.hoop;
    return { x, y: y + radius };
  }

  /** Degrees that bring a place among the seats to the door. */
  angleFor(seat: number): number {
    return 180 + (seat * 360) / this.#board.hoopSeats;
  }

  /** Left alone it turns, slowly: the browser does it without drawing. */
  turnLazily(): void {
    if (this.#lazy || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const turn = (angle: number): Keyframe => ({
      transform: `rotate(${angle}deg)`,
    });
    this.#lazy = this.#ring.animate(
      [turn(this.#angle), turn(this.#angle + 360)],
      { duration: LAZY_TURN, iterations: Infinity },
    );
  }

  /** Stops the lazy turning; the angle it was at, to go on from there. */
  take(): number {
    this.#angle = this.#turned;
    this.#lazy?.cancel();
    this.#lazy = null;
    return this.#angle;
  }

  turnTo(angle: number): void {
    this.#angle = angle;
  }

  get #turned(): number {
    const time = Number(this.#lazy?.currentTime ?? 0);
    return this.#angle + ((time % LAZY_TURN) / LAZY_TURN) * 360;
  }

  /** Where a place among the seats is now, in radians from the right. */
  #radians(seat: number): number {
    const degrees = this.#turned - 90 - (seat * 360) / this.#board.hoopSeats;
    return (degrees * Math.PI) / 180;
  }

  // --------------------------------------------------------------- drawing

  draw(): void {
    if (this.#isFlowerStale)
      this.#living.draw(cleared(this.#petals), this.#growing, this.#swell);
    if (this.#isRingStale) this.#drawRing();
    if (!this.#lazy) this.#ring.style.transform = `rotate(${this.#angle}deg)`;
    this.#isFlowerStale = this.#isRingStale = false;
  }

  #drawRing(): void {
    const ctx = cleared(this.#ring);
    const { hoop, scale } = this.#layout;
    const width = CORD * scale;
    const cap = (width / 2 + 2.2 * scale) / hoop.radius;
    const step = (Math.PI * 2) / this.#board.hoopSeats;
    let seat = 0;
    for (const { color, length } of this.#arcs) {
      const from = -Math.PI / 2 - seat * step - cap;
      const to = -Math.PI / 2 - (seat + length) * step + cap;
      const track = Track.around(hoop.radius, from, Math.min(from, to));
      drawCord(ctx, track, 0, track.length, { color, width, shadow: 0.5 });
      seat += length;
    }
  }

  #drawWood(density: number): void {
    const ctx = fit(this.#wood, this.#half * 2, this.#half * 2, density);
    ctx.translate(this.#half, this.#half);
    const { hoop, scale } = this.#layout;
    drawHoop(ctx, hoop.radius, this.#board.hoopSeats, scale, density);
  }

  /**
   * Moves the finished flower into a box of the stage, as big as it fits, and
   * tells where it goes. Once it has stopped it is drawn again, sharp at its
   * new size.
   */
  present(
    box: { x: number; y: number; width: number; height: number },
    isSettled: boolean,
  ): Point & { radius: number } {
    const { hoop, scale } = this.#layout;
    const reach = hoop.radius + RIM * scale;
    const zoom = Math.min(
      box.width / (reach * 2),
      box.height / (reach * 2 + CLAMP * scale),
      ZOOM / scale,
    );
    const x = box.x + box.width / 2;
    const y = box.y + (box.height + CLAMP * scale * zoom) / 2;
    this.#element.style.transform = `translate(${x - hoop.x}px, ${y - hoop.y}px) scale(${zoom})`;
    if (isSettled) {
      const density = this.#density * zoom;
      const half = this.#half;
      this.#drawWood(density);
      const ctx = fit(this.#petals, half * 2, half * 2, density);
      ctx.translate(half, half);
      drawFlower(ctx, this.#flower, this.#flowerRadius, "bloom");
    }
    return { x, y, radius: hoop.radius * zoom };
  }
}

/** The same angle between -180 and 180 degrees, in radians. */
const wrap = (angle: number): number =>
  Math.atan2(Math.sin(angle), Math.cos(angle));
