import type { Color, Petal } from "../rules/types.ts";
import type { Dice } from "./dice.ts";

/** Shape of a petal: round, almond, in between, or a pearl. */
export type Shape = "round" | "almond" | "soft" | "pearl";

/** A ring of petals. Lengths are in hundredths of the radius of the flower. */
export interface Whorl {
  readonly shape: Shape;
  readonly count: number;
  /** Degrees, clockwise from the top. */
  readonly offset: number;
  /** Repeated around the whorl. */
  readonly colors: readonly Color[];
  readonly from: number;
  readonly to: number;
  readonly width: number;
}

export interface Flower {
  readonly name: string;
  /** From the heart outwards. */
  readonly whorls: readonly Whorl[];
  readonly petals: readonly Petal[];
}

/** Petals as a multiple of the symmetry; turned = half a step off. */
type Step = readonly [shape: Shape, times: number, turned?: "turned"];

/** How flowers are put together, whatever their symmetry and colors. */
const RECIPES: readonly (readonly Step[])[] = [
  // star
  [
    ["almond", 1],
    ["almond", 1, "turned"],
  ],
  // primrose
  [
    ["round", 1],
    ["round", 1],
  ],
  // anemone
  [
    ["pearl", 2],
    ["round", 1],
  ],
  // camellia
  [
    ["round", 1],
    ["round", 1, "turned"],
    ["round", 1],
  ],
  // cornflower
  [
    ["almond", 1],
    ["soft", 1, "turned"],
    ["pearl", 1],
  ],
  // dahlia
  [
    ["round", 1],
    ["round", 2, "turned"],
    ["round", 2],
  ],
  // aster
  [
    ["soft", 1],
    ["almond", 2, "turned"],
    ["almond", 2],
  ],
  // verbena
  [
    ["pearl", 1],
    ["pearl", 2, "turned"],
    ["pearl", 2],
  ],
  // sunflower
  [
    ["pearl", 2],
    ["almond", 2],
    ["almond", 2, "turned"],
  ],
  // peony
  [
    ["round", 1],
    ["round", 1, "turned"],
    ["round", 2],
    ["soft", 2, "turned"],
  ],
  // cosmos
  [
    ["round", 1],
    ["round", 2],
    ["soft", 2, "turned"],
    ["pearl", 2],
  ],
  // gerbera
  [
    ["pearl", 1],
    ["pearl", 2],
    ["round", 2],
    ["round", 2, "turned"],
  ],
  // chrysanthemum
  [
    ["almond", 1],
    ["almond", 2, "turned"],
    ["almond", 2],
    ["almond", 2, "turned"],
  ],
  // zinnia
  [
    ["round", 1],
    ["round", 2],
    ["round", 3],
    ["round", 3, "turned"],
  ],
  // passionflower
  [
    ["soft", 1],
    ["pearl", 2],
    ["almond", 2, "turned"],
    ["soft", 2],
    ["pearl", 2, "turned"],
  ],
];

const sizeOf = (steps: readonly Step[], symmetry: number): number =>
  steps.reduce((sum, [, times]) => sum + times * symmetry, 1);

/** How much room a petal takes of the arc it could fill, by shape. */
const FULLNESS: Readonly<Record<Shape, readonly [few: number, many: number]>> =
  {
    round: [0.62, 0.82],
    soft: [0.6, 0.76],
    almond: [0.55, 0.68],
    pearl: [0.98, 0.98],
  };

/** Half the arc between two petals of a whorl, for a circle of radius 1. */
const HALF_GAP: Readonly<Record<number, number>> = Object.fromEntries(
  Array.from({ length: 28 }, (_, i) => i + 4).map((n) => [
    n,
    // geometry only: levels never depend on it
    Math.tan(Math.PI / n),
  ]),
);

type Ring = Omit<Whorl, "colors">;

/** Gives every whorl its place between the heart and the edge. */
function arrange(steps: readonly Step[], symmetry: number): Ring[] {
  const heart = 16 - 1.6 * steps.length;
  const weights = steps.map(([shape], i) =>
    shape !== "pearl" ? 1 + 0.12 * i : i === steps.length - 1 ? 0.86 : 0.62,
  );
  const edge = steps.at(-1)![0] === "pearl" ? 102 : 99;
  const share =
    (edge - heart) / weights.reduce((sum, weight) => sum + weight, 0);
  const rings: Ring[] = [
    {
      shape: "pearl",
      count: 1,
      offset: 0,
      from: -heart,
      to: heart,
      width: heart * 2,
    },
  ];
  let tip = heart;
  let room = heart;
  let inner = heart * 2;
  steps.forEach(([shape, times, turned], i) => {
    const count = times * symmetry;
    const offset = turned ? 180 / count : 0;
    const depth = weights[i]! * share;
    const next = tip + depth;
    const [few, many] = FULLNESS[shape];
    const fullness =
      few + ((many - few) * (Math.min(count, 16) - 5)) / (16 - 5);
    if (shape === "pearl") {
      const middle = tip + depth / 2 + 0.5;
      const size = Math.min(
        depth + 0.5,
        2 * middle * HALF_GAP[count]! * fullness,
      );
      rings.push({
        shape,
        count,
        offset,
        from: middle - size / 2,
        to: middle + size / 2,
        width: size,
      });
    } else {
      // the base hides where the petals inside it are widest
      const hidden = Math.min(room * 0.62, inner * 0.5);
      const from = Math.max(heart - 1, tip - hidden);
      const widest = next - (next - from) * 0.35;
      const width = Math.min(
        2 * widest * HALF_GAP[count]! * fullness,
        (next - from) * 1.1,
      );
      rings.push({ shape, count, offset, from, to: next, width });
    }
    tip = next;
    room = depth;
    inner = rings.at(-1)!.width;
  });
  return rings;
}

/** Petals numbered from the heart outwards, each resting on those inside it. */
export function petalsOf(whorls: readonly Whorl[]): Petal[] {
  const petals: Petal[] = [];
  let inner: Petal[] = [];
  whorls.forEach((ring, whorl) => {
    // angles in 720ths of a turn stay whole for every count in use
    const reach = whorl > 0 ? 180 / whorls[whorl - 1]!.count + 0.01 : 0;
    const own = Array.from({ length: ring.count }, (_, k): Petal => {
      const angle = ring.offset + (k * 360) / ring.count;
      const deps = inner.filter(
        (p) => whorl === 1 || apart(p.angle, angle) <= reach,
      );
      return {
        id: petals.length + k,
        whorl,
        angle,
        color: ring.colors[k % ring.colors.length]!,
        deps: deps.map((p) => p.id),
      };
    });
    petals.push(...own);
    inner = own;
  });
  return petals;
}

const apart = (a: number, b: number): number => {
  const turn = Math.abs(a - b) % 360;
  return Math.min(turn, 360 - turn);
};

export interface FlowerWish {
  readonly petals: number;
  readonly colors: number;
  /** Dyes to choose from: the first ones of the theme. */
  readonly palette: number;
  /** It must be possible to fill it with this many threads. */
  readonly threads: number;
}

/** The fewest threads that fill the petals: no thread outgrows a spool. */
export function fewestThreads(petals: readonly Petal[], turns: number): number {
  const totals = new Map<Color, number>();
  for (const { color } of petals)
    totals.set(color, (totals.get(color) ?? 0) + 1);
  return [...totals.values()].reduce(
    (sum, total) => sum + Math.ceil(total / turns),
    0,
  );
}

const SYMMETRIES = [5, 6, 7, 8] as const;
export type Symmetry = (typeof SYMMETRIES)[number];

/** Stitches a single thread can have: as many as the turns of a spool. */
export const LONGEST = 12;

export interface Bloom extends Omit<Flower, "name"> {
  readonly symmetry: Symmetry;
  /** Recipe and symmetry: two flowers of the same build look alike. */
  readonly build: string;
}

/** Grows a flower of about the wished size, unlike those already seen. */
export function growFlower(
  dice: Dice,
  wish: FlowerWish,
  seen: ReadonlySet<string> = new Set(),
): Bloom {
  const options = RECIPES.flatMap((steps, recipe) =>
    SYMMETRIES.map((symmetry) => ({
      steps,
      symmetry,
      build: `${recipe}/${symmetry}`,
      miss: Math.abs(sizeOf(steps, symmetry) - wish.petals),
    })),
  ).sort((a, b) => a.miss - b.miss);
  const near = options.filter(
    (o) => o.miss <= Math.max(options[0]!.miss, wish.petals * 0.09, 1),
  );
  const fresh = near.filter((o) => !seen.has(o.build));
  for (;;) {
    const { steps, symmetry, build } = dice.pick(fresh.length ? fresh : near);
    const rings = arrange(steps, symmetry);
    const colors = paint(dice, rings, wish);
    const whorls = rings.map((ring, i) => ({ ...ring, colors: colors[i]! }));
    const petals = petalsOf(whorls);
    if (fewestThreads(petals, LONGEST) <= wish.threads)
      return { whorls, petals, symmetry, build };
  }
}

/** Gives the whorls their colors: as many as asked, if the flower has room. */
function paint(
  dice: Dice,
  rings: readonly Ring[],
  { colors, palette: dyes }: FlowerWish,
): Color[][] {
  const every = dice.shuffle(Array.from({ length: dyes }, (_, c) => c));
  for (let attempt = 0; ; attempt++) {
    const wanted = Math.max(2, colors - Math.floor(attempt / 40));
    const palette = every.slice(0, wanted);
    const out: Color[][] = [];
    rings.forEach((ring, i) => {
      const inner = out[i - 1] ?? [];
      const fresh = palette.filter((c) => !inner.includes(c));
      const main = dice.pick(fresh.length ? fresh : palette);
      const canAlternate = i > 0 && ring.count >= 10 && ring.count % 2 === 0;
      const others = palette.filter((c) => c !== main);
      out.push(
        canAlternate && dice.chance(0.55) ? [main, dice.pick(others)] : [main],
      );
    });
    const totals = new Map<Color, number>();
    rings.forEach((ring, i) => {
      for (let k = 0; k < ring.count; k++) {
        const color = out[i]![k % out[i]!.length]!;
        totals.set(color, (totals.get(color) ?? 0) + 1);
      }
    });
    // a thread has two stitches at least
    if (totals.size === wanted && [...totals.values()].every((t) => t > 1))
      return out;
  }
}
