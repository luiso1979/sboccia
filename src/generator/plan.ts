import type { Deal } from "./deal.ts";
import { Dice } from "./dice.ts";

export const PER_CHAPTER = 12;

export interface Plan extends Deal {
  readonly petals: number;
  readonly colors: number;
  /** Dyes the colors are chosen from. */
  readonly palette: number;
  /** Wins out of 100 for someone who never thinks ahead: see casualWins. */
  readonly ease: number;
}

/** What a chapter teaches: a card explains it when it first shows up. */
export type Lesson =
  | "release"
  | "order"
  | "pour"
  | "pull"
  | "frayed"
  | "knot"
  | "eyelet"
  | "button"
  | "veil";

const LESSONS: Readonly<Record<number, Lesson>> = {
  1: "release",
  4: "order",
  13: "pour",
  25: "pull",
  37: "frayed",
  39: "knot",
  49: "eyelet",
  53: "button",
  57: "veil",
};

export const lessonOf = (level: number): Lesson | null =>
  LESSONS[level] ?? null;

const PLAIN: Plan = {
  petals: 0,
  colors: 3,
  palette: 5,
  ease: 100,
  hoopSeats: 16,
  spools: 3,
  wound: 0,
  sorted: false,
  loose: 0,
  frayed: 0,
  knots: 0,
  buttons: 0,
  colorEyelets: 0,
  veils: 0,
};

/** Only spools of one color: what counts is the order. */
const order = (
  petals: number,
  colors: number,
  spools: number,
  hoopSeats: number,
  ease: number,
): Plan => ({
  ...PLAIN,
  petals,
  colors,
  spools,
  wound: spools,
  sorted: true,
  hoopSeats,
  ease,
});

/** Mixed spools to be sorted, still without the table. */
const sort = (
  petals: number,
  colors: number,
  spools: number,
  wound: number,
  hoopSeats: number,
  ease: number,
): Plan => ({ ...PLAIN, petals, colors, spools, wound, hoopSeats, ease });

const table = (
  petals: number,
  colors: number,
  wound: number,
  loose: number,
  ease: number,
  more: Partial<Plan> = {},
): Plan => ({ ...PLAIN, petals, colors, wound, loose, ease, ...more });

/** The first five chapters: one new thing at a time. */
const TAUGHT: readonly Plan[] = [
  // Germogli: the hoop and the flower
  order(11, 2, 2, 16, 100),
  order(16, 3, 3, 16, 100),
  order(19, 3, 4, 14, 100),
  order(22, 3, 4, 14, 90),
  order(25, 4, 5, 14, 80),
  order(26, 4, 5, 14, 65),
  order(31, 4, 6, 14, 55),
  order(31, 4, 6, 14, 45),
  order(36, 5, 6, 14, 40),
  order(37, 4, 6, 14, 30),
  order(37, 5, 7, 14, 25),
  order(41, 5, 7, 14, 20),
  // Rugiada: mixed spools
  sort(13, 3, 3, 3, 16, 100),
  sort(16, 3, 3, 4, 16, 95),
  sort(19, 3, 4, 5, 14, 90),
  sort(22, 4, 4, 6, 14, 80),
  sort(25, 4, 4, 6, 14, 70),
  sort(26, 4, 4, 7, 14, 60),
  sort(31, 4, 5, 8, 14, 50),
  sort(31, 4, 5, 9, 14, 40),
  sort(36, 5, 5, 9, 14, 35),
  sort(37, 5, 5, 10, 14, 28),
  sort(41, 5, 5, 10, 14, 22),
  sort(43, 5, 6, 12, 14, 16),
  // Radici: the table
  table(13, 3, 2, 1, 100),
  table(16, 3, 2, 2, 100),
  table(19, 3, 2, 3, 95),
  table(22, 4, 3, 3, 85),
  table(25, 4, 3, 4, 70),
  table(26, 4, 3, 4, 60),
  table(31, 4, 3, 5, 50),
  table(31, 4, 4, 5, 40),
  table(36, 4, 4, 6, 30),
  table(37, 5, 4, 6, 24),
  table(41, 5, 4, 7, 17),
  table(43, 5, 5, 7, 12),
  // Innesti: frayed ends, threads to tie together
  table(19, 3, 2, 3, 95, { frayed: 1 }),
  table(22, 3, 3, 3, 85, { frayed: 2 }),
  table(19, 3, 2, 3, 90, { knots: 1 }),
  table(25, 4, 3, 4, 70, { knots: 1 }),
  table(26, 4, 3, 5, 60, { knots: 1, frayed: 1 }),
  table(31, 4, 3, 5, 50, { knots: 1, frayed: 1 }),
  table(31, 4, 4, 5, 40, { knots: 1, frayed: 2 }),
  table(36, 4, 4, 6, 30, { knots: 2 }),
  table(37, 5, 4, 6, 24, { knots: 1, frayed: 2 }),
  table(41, 5, 4, 7, 18, { knots: 2, frayed: 1 }),
  table(41, 5, 4, 7, 14, { knots: 1, frayed: 3 }),
  table(43, 5, 5, 7, 10, { knots: 2, frayed: 2 }),
  // Giardino: the obstacles
  table(22, 4, 3, 3, 80, { colorEyelets: 1 }),
  table(26, 4, 3, 4, 55, { colorEyelets: 1 }),
  table(31, 4, 3, 5, 35, { colorEyelets: 1 }),
  table(37, 5, 4, 6, 20, { colorEyelets: 1 }),
  table(22, 4, 3, 3, 75, { buttons: 1 }),
  table(26, 4, 3, 4, 50, { buttons: 1 }),
  table(36, 4, 4, 6, 30, { buttons: 1 }),
  table(41, 5, 4, 7, 15, { buttons: 2 }),
  table(25, 4, 3, 4, 65, { veils: 2 }),
  table(31, 4, 4, 5, 40, { veils: 3 }),
  table(37, 5, 4, 6, 20, { veils: 3, buttons: 1 }),
  table(43, 5, 5, 7, 8, { veils: 3, colorEyelets: 1, frayed: 1 }),
];

/** Levels of the first five chapters, which teach the game. */
export const TAUGHT_LEVELS = TAUGHT.length;

/** Chapters after those before the difficulty is all there: level 500. */
const CLIMB = 36;

/** From `first`, multiplied at every chapter; exact on every device. */
function climb(first: number, factor: number, chapter: number): number {
  let ease = first;
  for (let i = Math.min(chapter, CLIMB); i > 0; i--) ease *= factor;
  return ease;
}

/**
 * How easy a level is after the first five chapters. Each starts with a
 * breath, then goes down from `top` to `bottom`: from 25% to 9% in the first,
 * from 0.1% to 0.01% from level 500 on.
 */
function easeOf(chapter: number, step: number): number {
  if (step === 0) return climb(32, 0.90823, chapter);
  const top = climb(25, 0.85782, chapter);
  const bottom = climb(9, 0.82781, chapter);
  const left = (PER_CHAPTER - 1 - step) / (PER_CHAPTER - 2);
  return bottom + (top - bottom) * left * left;
}

/** Grows with x and never reaches 1; exact on every device. */
const towards = (x: number, half: number): number => x / (x + half);

const OBSTACLES = [
  "frayed",
  "knots",
  "buttons",
  "colorEyelets",
  "veils",
] as const;

/**
 * From the sixth chapter on everything mixes, harder and harder. The `take` is
 * another go at the same level: same flower, other obstacles.
 */
function endless(level: number, take: number): Plan {
  const beyond = level - 1 - TAUGHT.length;
  const chapter = Math.floor(beyond / PER_CHAPTER);
  const wave = (beyond % PER_CHAPTER) / (PER_CHAPTER - 1);
  let dice = new Dice(0xe7d1e55, level);
  // each chapter starts with a breath and ends above the one before
  const height = towards(chapter + wave, 5);
  const petals = Math.round(31 + 9 * height + (10 + 6 * height) * wave);
  const colors = petals < 34 ? 4 : petals < 46 || dice.chance(0.5) ? 5 : 6;
  const deeper = { palette: 6 };
  if (take) dice = new Dice(0xe7d1e55, level, take);

  const step = beyond % PER_CHAPTER;
  const ease = easeOf(chapter, step);

  // now and then a flower without the table, for a change of pace: as long as
  // it can be as hard as it should
  if (step === 3 && ease > 10)
    return { ...order(petals + 3, 5, 8, 14, ease), ...deeper };
  if (step === 7 && ease > 2)
    return { ...sort(petals, colors, 6, 12, 14, ease), ...deeper };

  const loose = petals < 36 ? 5 : petals < 42 ? 6 : petals < 49 ? 7 : 8;
  const wide = petals >= 45 && dice.chance(0.5);
  const wound = (petals < 36 ? 3 : petals < 46 ? 4 : 5) + (wide ? 2 : 0);
  const count = 1 + (wave > 0.3 ? 1 : 0) + (dice.chance(height) ? 1 : 0);
  const more: Partial<Record<(typeof OBSTACLES)[number], number>> = {};
  // threads with no obstacle yet: each can have one only
  let plain = loose - 1;
  for (const obstacle of dice.shuffle(OBSTACLES).slice(0, count)) {
    const most = {
      frayed: 3,
      knots: loose > 6 ? 2 : 1,
      buttons: loose > 6 ? 2 : 1,
      colorEyelets: 1,
      veils: 3,
    }[obstacle];
    const threads = {
      frayed: 1,
      knots: 2,
      buttons: 1,
      colorEyelets: 0,
      veils: 0,
    }[obstacle];
    const room = threads ? Math.floor(plain / threads) : most;
    const amount = Math.min(dice.int(1, most), room);
    more[obstacle] = amount;
    plain -= amount * threads;
  }
  return table(petals, colors, wound, loose, ease, {
    ...more,
    ...deeper,
    spools: wide ? 4 : 3,
    hoopSeats: dice.pick(
      ease < 1 ? [12, 12, 14] : height > 0.4 ? [14, 14, 16] : [14, 16, 16],
    ),
  });
}

export const planOf = (level: number, take = 0): Plan =>
  TAUGHT[level - 1] ?? endless(level, take);

/** Flower of the day: always demanding, never desperate. */
export function planOfDay(dice: Dice): Plan {
  const obstacle = dice.pick([
    { knots: 1 },
    { frayed: 2 },
    { buttons: 1 },
    { colorEyelets: 1 },
    { veils: 3 },
  ]);
  return table(dice.pick([31, 36, 37, 41]), 5, 4, dice.int(5, 6), 25, {
    ...obstacle,
    palette: 6,
  });
}

/**
 * The same plan, made easier step by step: a level that cannot be made gives
 * way to one that can. Past the last step there is always a solution.
 */
export function soften(plan: Plan, step: number): Plan {
  if (step === 0) return plan;
  const fewer = (count: number): number => Math.max(0, count - step);
  return {
    ...plan,
    frayed: fewer(plan.frayed),
    knots: fewer(plan.knots),
    buttons: fewer(plan.buttons),
    veils: fewer(plan.veils),
    colorEyelets: fewer(plan.colorEyelets),
    hoopSeats: plan.hoopSeats + Math.max(0, step - 2) * 2,
  };
}
