import { Dice } from "./dice.ts";
import {
  growFlower,
  type Bloom,
  type Flower,
  type Symmetry,
} from "./flower.ts";
import { CHAPTERS, NAMES, VARIETIES } from "./names.ts";
import {
  PER_CHAPTER,
  planOf,
  planOfDay,
  TAUGHT_LEVELS,
  type Plan,
} from "./plan.ts";

/*
 * The flowers alone, without the levels: quick enough to draw a whole chapter
 * of the collection.
 */

/** Number of the level, or the day as yyyy-mm-dd for the flower of the day. */
export type LevelId = number | string;

/**
 * Levels are the same for everybody, forever. Changing anything that takes part
 * in making them changes them all: raise this when it happens on purpose, so
 * that what is saved about the old ones is not taken for the new.
 */
export const EDITION = 2;
/** Where every random choice starts from: it has never changed. */
const SEED = 1;

/** The second edition made the levels after the first five chapters harder. */
export const isSameSince = (edition: number, id: LevelId): boolean =>
  edition === EDITION || typeof id === "string" || id <= TAUGHT_LEVELS;

export const seedOf = (id: LevelId): readonly number[] =>
  typeof id === "number"
    ? [SEED, 1, id]
    : [SEED, 2, ...id.split("-").map(Number)];

export const planFor = (id: LevelId, take = 0): Plan =>
  typeof id === "number"
    ? planOf(id, take)
    : planOfDay(new Dice(...seedOf(id), 0x9a7));

/** One thread to spare, so that there is more than one way to cut them. */
const wishOf = (plan: Plan): Plan & { threads: number } => ({
  ...plan,
  threads: Math.max(plan.colors, plan.wound + plan.loose - 1),
});

export const chapterOf = (level: number): number =>
  Math.floor((level - 1) / PER_CHAPTER);
export const firstLevelOf = (chapter: number): number =>
  chapter * PER_CHAPTER + 1;

/** In the first chapters every flower has a name of its own. */
const NAMED_CHAPTERS = 5;

const chapters = new Map<number, readonly Flower[]>();

export function flowersOf(chapter: number): readonly Flower[] {
  const known = chapters.get(chapter);
  if (known) return known;
  const seen = new Set<string>();
  const blooms: Bloom[] = [];
  for (let i = 0; i < PER_CHAPTER; i++) {
    const level = firstLevelOf(chapter) + i;
    const dice = new Dice(...seedOf(level), 0xf10);
    const bloom = growFlower(dice, wishOf(planOf(level)), seen);
    seen.add(bloom.build);
    blooms.push(bloom);
  }
  const names = nameThem(
    chapter,
    blooms.map((bloom) => bloom.symmetry),
  );
  const flowers = blooms.map(({ whorls, petals }, i) => ({
    name: names[i]!,
    whorls,
    petals,
  }));
  chapters.set(chapter, flowers);
  return flowers;
}

function nameThem(
  chapter: number,
  symmetries: readonly Symmetry[],
): readonly string[] {
  const used = new Map<Symmetry, number>();
  const early = chapter < NAMED_CHAPTERS;
  if (early)
    for (let before = 0; before < chapter; before++)
      for (const flower of flowersOf(before)) {
        const symmetry = Object.entries(NAMES).find(([, names]) =>
          names.includes(flower.name),
        )![0];
        const key = Number(symmetry) as Symmetry;
        used.set(key, (used.get(key) ?? 0) + 1);
      }
  const dice = new Dice(SEED, 3, chapter);
  const varieties = dice.shuffle(VARIETIES);
  const lists = new Map(
    ([5, 6, 7, 8] as const).map((symmetry) => [
      symmetry,
      early ? NAMES[symmetry] : dice.shuffle(NAMES[symmetry]),
    ]),
  );
  return symmetries.map((symmetry, i) => {
    const list = lists.get(symmetry)!;
    const at = used.get(symmetry) ?? 0;
    used.set(symmetry, at + 1);
    const name = list[at % list.length]!;
    return early && at < list.length
      ? name
      : `${name} ${varieties[i % varieties.length]!}`;
  });
}

export function flowerOf(id: LevelId): Flower {
  if (typeof id === "number")
    return flowersOf(chapterOf(id))[(id - 1) % PER_CHAPTER]!;
  const dice = new Dice(...seedOf(id), 0xf10);
  const { symmetry, whorls, petals } = growFlower(dice, wishOf(planFor(id)));
  return { name: dice.pick(NAMES[symmetry]), whorls, petals };
}

const ROMAN = ["", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX"];

export function chapterName(chapter: number): string {
  const name = CHAPTERS[chapter % CHAPTERS.length]!;
  const round = Math.floor(chapter / CHAPTERS.length);
  return name + (ROMAN[round] ?? ` ${round + 1}`);
}
