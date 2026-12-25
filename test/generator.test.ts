import { describe, expect, it } from "vitest";
import {
  chapterName,
  EDITION,
  flowerOf,
  flowersOf,
  planFor,
} from "../src/generator/garden.ts";
import { findLevel, levelFrom, type Level } from "../src/generator/level.ts";
import { CHAPTERS } from "../src/generator/names.ts";
import { PER_CHAPTER } from "../src/generator/plan.ts";
import { READY } from "../src/generator/ready.ts";
import { isComplete, isLegal, play, start } from "../src/rules/game.ts";
import type { Color } from "../src/rules/types.ts";
import { Solver } from "../src/solver/solver.ts";

const make = (id: number | string): Level => levelFrom(id, findLevel(id))!;

/** A short name for everything a level is made of. */
function digest({ board, par }: Level): string {
  const text = JSON.stringify([board, par]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Hard levels take their time to be found. */
const SLOW = 60_000;

describe("levels", () => {
  const some = [
    1, 2, 8, 13, 20, 24, 25, 31, 36, 37, 39, 44, 48, 49, 53, 57, 60,
  ];
  const far = [61, 64, 68, 72, 100, 144, 311, 1200, 25_001];

  it.each([...some, ...far, "2026-12-24", "2027-02-28"])(
    "%s can be finished",
    (id) => {
      const level = make(id);
      const { board, par } = level;
      const { moves } = new Solver(board, start(board)).solve(200_000, 1.25);
      let state = start(board);
      for (const move of moves) {
        expect(isLegal(board, state, move)).toBe(true);
        state = play(board, state, move).state;
      }
      expect(isComplete(state)).toBe(true);
      expect(par).toBeGreaterThan(0);
      expect(par).toBeLessThanOrEqual(moves.length);
    },
    SLOW,
  );

  it("have exactly the thread the flower needs", () => {
    for (const id of [5, 30, 60, 75]) {
      const { board } = make(id);
      const count = (color: Color): number =>
        [
          ...board.spools.flat(),
          ...board.threads.map((t) => ({ ...t, length: t.cells.length })),
        ].reduce((sum, w) => sum + (w.color === color ? w.length : 0), 0);
      for (const color of new Set(board.petals.map((p) => p.color)))
        expect(count(color)).toBe(
          board.petals.filter((p) => p.color === color).length,
        );
    }
  });

  it("have the obstacles of their plan", () => {
    for (const id of [39, 48, 49, 53, 57, 59]) {
      const { board } = make(id);
      const plan = planFor(id);
      const { threads, eyelets } = board;
      const both = threads.filter((t) => t.frayed.every(Boolean)).length;
      expect(both).toBe(plan.knots);
      expect(threads.filter((t) => t.button !== null)).toHaveLength(
        plan.buttons,
      );
      expect(threads.filter((t) => t.veiled)).toHaveLength(plan.veils);
      expect(eyelets.filter((e) => e.color !== null)).toHaveLength(
        plan.colorEyelets,
      );
    }
  });

  /*
   * If this fails, the levels of everybody have changed. When it is on
   * purpose, raise EDITION and write down the new ones.
   */
  it(
    "never change",
    () => {
      expect(EDITION).toBe(2);
      expect(
        Object.fromEntries(
          [1, 12, 24, 36, 48, 60, 72, 150, 504, "2026-12-24"].map((id) => [
            id,
            digest(make(id)),
          ]),
        ),
      ).toMatchSnapshot();
    },
    SLOW,
  );

  it(
    "are ready for the first thousand",
    () => {
      const ready = READY.flatMap((chapter) => chapter.split(" "));
      expect(ready.length).toBeGreaterThanOrEqual(1000);
      for (const id of [1, 60, 61, 72, 250, 440, 734]) {
        const { attempt, par } = findLevel(id);
        expect(ready[id - 1], `${id}: run pnpm ready`).toBe(
          `${attempt.toString(36)}.${par.toString(36)}`,
        );
      }
    },
    SLOW,
  );
});

describe("difficulty", () => {
  it("grows from chapter to chapter, with a breath at each start", () => {
    const ease = (chapter: number, step: number): number =>
      planFor(chapter * PER_CHAPTER + step + 1).ease;
    const last = PER_CHAPTER - 1;
    for (let chapter = 5; chapter < 41; chapter++) {
      expect(ease(chapter + 1, 0)).toBeLessThan(ease(chapter, 0));
      expect(ease(chapter + 1, last)).toBeLessThan(ease(chapter, last));
      expect(ease(chapter + 1, 0)).toBeGreaterThan(ease(chapter, last));
    }
  });

  it("goes between 0.1% and 0.01% from level 500 on", () => {
    for (const chapter of [41, 60, 83, 2000]) {
      const eases = Array.from(
        { length: PER_CHAPTER },
        (_, i) => planFor(chapter * PER_CHAPTER + i + 1).ease,
      );
      expect(eases[0]).toBeCloseTo(1, 2);
      expect(eases[1]).toBeCloseTo(0.1, 3);
      expect(eases.at(-1)).toBeCloseTo(0.01, 4);
    }
  });
});

describe("flowers", () => {
  it("rest every petal on petals nearer to the heart", () => {
    for (let chapter = 0; chapter < 12; chapter++)
      for (const { petals } of flowersOf(chapter)) {
        petals.forEach((petal, i) => {
          expect(petal.id).toBe(i);
          expect(petal.deps.length > 0).toBe(i > 0);
          for (const dep of petal.deps)
            expect(petals[dep]!.whorl).toBe(petal.whorl - 1);
        });
        expect(petals.length).toBeLessThanOrEqual(64);
      }
  });

  it("have names of their own for five chapters", () => {
    const names = [0, 1, 2, 3, 4].flatMap((chapter) =>
      flowersOf(chapter).map((f) => f.name),
    );
    expect(new Set(names).size).toBe(names.length);
  });

  it("do not look alike within a chapter", () => {
    for (let chapter = 0; chapter < 20; chapter++) {
      const looks = flowersOf(chapter).map((f) =>
        f.whorls.map((w) => `${w.count}${w.shape}${w.offset}`).join(),
      );
      expect(new Set(looks).size).toBeGreaterThanOrEqual(PER_CHAPTER - 2);
    }
  });

  it("change every day", () => {
    const looks = Array.from({ length: 28 }, (_, i) =>
      JSON.stringify(
        flowerOf(`2027-02-${String(i + 1).padStart(2, "0")}`).whorls,
      ),
    );
    expect(new Set(looks).size).toBe(looks.length);
  });
});

it("names chapters without end", () => {
  expect(chapterName(0)).toBe("Germogli");
  expect(chapterName(CHAPTERS.length)).toBe("Germogli II");
  expect(chapterName(CHAPTERS.length * 10)).toBe("Germogli 11");
});
