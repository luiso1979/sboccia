import type { Flower, Whorl } from "../generator/flower.ts";
import { isReady } from "../rules/game.ts";
import type { Color, Petal } from "../rules/types.ts";
import type { Ctx } from "./embroidery.ts";
import { CLOTH, DYES, INK, IVORY, STRETCHED, withAlpha } from "./palette.ts";
import { petalOutline } from "./shapes.ts";

type Drawable = Pick<Flower, "whorls" | "petals">;

interface Stitches {
  readonly outline: Path2D;
  readonly dark: Path2D;
  readonly light: Path2D;
}

const stitchCache = new WeakMap<Whorl, Map<number, Stitches>>();

/** Satin stitches fanning out from the base of a petal. */
function stitchesOf(whorl: Whorl, spacing: number): Stitches {
  const bySpacing = stitchCache.get(whorl) ?? new Map<number, Stitches>();
  stitchCache.set(whorl, bySpacing);
  const known = bySpacing.get(spacing);
  if (known) return known;
  const { from, to, width, shape } = whorl;
  const dark = new Path2D();
  const light = new Path2D();
  if (shape === "pearl") {
    for (let y = -width / 2; y <= width / 2; y += spacing * 1.1) {
      dark.moveTo(from - 1, y);
      dark.lineTo(to + 1, y);
      light.moveTo(from - 1, y + spacing * 0.55);
      light.lineTo(to + 1, y + spacing * 0.55);
    }
  } else {
    const count = Math.max(2, Math.round(width / spacing));
    for (let i = -count; i <= count; i++) {
      const wide = (i / count) * width * 0.62;
      const path = i & 1 ? dark : light;
      path.moveTo(from - 2, (i / count) * width * 0.12);
      path.quadraticCurveTo((from + to) / 2, wide * 0.95, to + 2, wide * 0.72);
    }
  }
  const stitches = { outline: petalOutline(whorl), dark, light };
  bySpacing.set(spacing, stitches);
  return stitches;
}

/** Stitches stay as fine as real ones, whatever the size of the flower. */
const spacingFor = (scale: number): number =>
  Math.max(1.9, Math.round((1.75 / scale) * 4) / 4);

interface PetalLook {
  /** 0 empty, 1 full. */
  readonly filled: number;
  /** Empty, but it can be filled: all those under it are full. */
  readonly ready: boolean;
  /** Just traced in pencil, like all the others. */
  readonly pencil?: boolean;
}

/** Draws one petal of a flower centered on the origin. */
function paintPetal(
  ctx: Ctx,
  { whorls }: Drawable,
  petal: Petal,
  scale: number,
  look: PetalLook,
): void {
  const whorl = whorls[petal.whorl]!;
  ctx.save();
  ctx.scale(scale, scale);
  if (petal.whorl === 0) {
    drawHeart(ctx, whorl.width / 2, petal.color, scale, look);
  } else {
    ctx.rotate(((petal.angle - 90) * Math.PI) / 180);
    if (look.filled < 1) drawEmptyPetal(ctx, whorl, petal.color, scale, look);
    if (look.filled > 0)
      drawPetal(ctx, whorl, petal.color, spacingFor(scale), scale, look.filled);
  }
  ctx.restore();
}

/** The whole flower at once, `radius` to the tip of the petals. */
export function drawFlower(
  ctx: Ctx,
  flower: Drawable,
  radius: number,
  look: "bloom" | "pencil",
): void {
  const pencil = look === "pencil";
  for (const petal of [...flower.petals].reverse())
    paintPetal(ctx, flower, petal, radius / 100, {
      filled: pencil ? 0 : 1,
      ready: false,
      pencil,
    });
}

/**
 * The flower being embroidered. Every whorl has a canvas of its own, so that a
 * petal can fill up behind those inside it without drawing all the others.
 */
export class LivingFlower {
  readonly #flower: Drawable;
  readonly #scale: number;
  readonly #density: number;
  readonly #half: number;
  readonly #layers: HTMLCanvasElement[];
  #open: boolean[];

  constructor(
    flower: Drawable,
    radius: number,
    density: number,
    open: readonly boolean[],
  ) {
    this.#flower = flower;
    this.#scale = radius / 100;
    this.#density = density;
    // the pearls of the last whorl reach a little further
    this.#half = Math.ceil(radius * 1.06);
    this.#layers = flower.whorls.map(() => {
      const layer = document.createElement("canvas");
      layer.width = layer.height = Math.round(this.#half * 2 * density);
      return layer;
    });
    this.#open = [...open];
    flower.whorls.forEach((_, whorl) => {
      this.#repaint(whorl);
    });
  }

  #context(whorl: number): CanvasRenderingContext2D {
    const ctx = this.#layers[whorl]!.getContext("2d")!;
    const d = this.#density;
    ctx.setTransform(d, 0, 0, d, this.#half * d, this.#half * d);
    return ctx;
  }

  #paint(petal: Petal): void {
    paintPetal(this.#context(petal.whorl), this.#flower, petal, this.#scale, {
      filled: this.#open[petal.id] ? 1 : 0,
      ready: isReady(petal, this.#open),
    });
  }

  #repaint(whorl: number): void {
    const half = this.#half;
    this.#context(whorl).clearRect(-half, -half, half * 2, half * 2);
    for (const petal of this.#flower.petals)
      if (petal.whorl === whorl) this.#paint(petal);
  }

  /** Records petals as full or empty and draws them, with those they free. */
  set(ids: readonly number[], open: boolean): void {
    const { petals } = this.#flower;
    const touched = new Set(ids);
    for (const id of ids) this.#open[id] = open;
    const around = petals.filter(
      (p) => touched.has(p.id) || p.deps.some((dep) => touched.has(dep)),
    );
    // a full petal hides the empty one under it, not the other way round
    if (open) around.forEach((petal) => this.#paint(petal));
    else
      for (const whorl of new Set(around.map((p) => p.whorl)))
        this.#repaint(whorl);
  }

  /**
   * Draws the flower around the origin. `growing` holds the petals on their
   * way, from 0 to 1; `swell` is the size of each whorl.
   */
  draw(
    ctx: Ctx,
    growing: ReadonlyMap<number, number>,
    swell: (whorl: number) => number = () => 1,
  ): void {
    for (let whorl = this.#layers.length - 1; whorl >= 0; whorl--) {
      const half = this.#half * swell(whorl);
      ctx.drawImage(this.#layers[whorl]!, -half, -half, half * 2, half * 2);
      for (const [id, filled] of growing) {
        const petal = this.#flower.petals[id]!;
        if (petal.whorl === whorl)
          paintPetal(ctx, this.#flower, petal, this.#scale, {
            filled,
            ready: true,
          });
      }
    }
  }
}

function pencilLine(ctx: Ctx, scale: number): void {
  ctx.strokeStyle = withAlpha(INK, 0.42);
  ctx.lineWidth = 1 / scale;
  ctx.setLineDash([2.6 / scale, 2 / scale]);
}

function drawEmptyPetal(
  ctx: Ctx,
  whorl: Whorl,
  color: Color,
  scale: number,
  { ready, pencil }: PetalLook,
): void {
  const { outline } = stitchesOf(whorl, spacingFor(scale));
  ctx.fillStyle = pencil ? CLOTH : STRETCHED;
  ctx.fill(outline);
  if (pencil) pencilLine(ctx, scale);
  else {
    const dye = DYES[color]!;
    // on a small flower the line is thicker, to be seen at all
    const line = Math.max(1, 0.7 / scale);
    ctx.setLineDash(ready ? [] : [3.1 * line, 2.3 * line]);
    if (color === IVORY) {
      // pale on pale: an edge makes it stand out
      ctx.strokeStyle = withAlpha(dye.dark, 0.85);
      ctx.lineWidth = (ready ? 3.4 : 2.5) * line;
      ctx.stroke(outline);
    }
    ctx.strokeStyle = dye.base;
    ctx.lineWidth = (ready ? 2 : 1.35) * line;
  }
  ctx.stroke(outline);
  ctx.setLineDash([]);
}

function drawPetal(
  ctx: Ctx,
  whorl: Whorl,
  color: Color,
  spacing: number,
  scale: number,
  filled: number,
): void {
  const { outline, dark, light } = stitchesOf(whorl, spacing);
  const dye = DYES[color]!;
  ctx.save();
  if (filled < 1) {
    // the stitches come out of the base
    const { from, to, width } = whorl;
    ctx.beginPath();
    ctx.rect(from - 3, -width, (to - from + 6) * filled, width * 2);
    ctx.clip();
  }
  ctx.fillStyle = withAlpha(INK, 0.22);
  ctx.strokeStyle = withAlpha(INK, 0.12);
  ctx.lineWidth = Math.min(2.4, 1.4 / scale);
  ctx.fill(outline);
  ctx.stroke(outline);
  ctx.fillStyle = dye.base;
  ctx.fill(outline);
  ctx.clip(outline);
  ctx.lineWidth = spacing * 0.47;
  ctx.strokeStyle = withAlpha(dye.dark, 0.4);
  ctx.stroke(dark);
  ctx.strokeStyle = withAlpha(dye.light, 0.62);
  ctx.stroke(light);
  ctx.restore();
}

/** French knots. */
function drawHeart(
  ctx: Ctx,
  radius: number,
  color: Color,
  scale: number,
  { filled, pencil }: PetalLook,
): void {
  const dye = DYES[color]!;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
  if (pencil) {
    ctx.fillStyle = CLOTH;
    ctx.fill();
    pencilLine(ctx, scale);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  if (filled <= 0) {
    ctx.fillStyle = STRETCHED;
    ctx.fill();
    ctx.fillStyle = withAlpha(dye.base, 0.25);
    ctx.fill();
    ctx.strokeStyle = dye.base;
    ctx.lineWidth = 2;
    ctx.stroke();
    return;
  }
  ctx.fillStyle = dye.dark;
  ctx.fill();
  const knot = Math.max(1.9, 1.05 / scale, radius / 7);
  ctx.fillStyle = dye.base;
  ctx.strokeStyle = dye.light;
  ctx.lineWidth = knot * 0.4;
  const reach = radius * 0.96 - knot;
  const rounds = Math.max(1, Math.round(reach / (knot * 1.9)));
  let left = (1 + 3 * rounds * (rounds + 1)) * filled;
  for (let ring = 0; ring <= rounds; ring++) {
    const r = (reach * ring) / rounds;
    const count = ring === 0 ? 1 : ring * 6;
    for (let k = 0; k < count && left > 0; k++, left--) {
      const a = (k / count) * Math.PI * 2 + ring * 0.5;
      ctx.beginPath();
      ctx.arc(r * Math.cos(a), r * Math.sin(a), knot, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
