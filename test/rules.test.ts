import { describe, expect, it } from "vitest";
import {
  bloom,
  isHeld,
  isLegal,
  isStuck,
  isVeiled,
  play,
  refusePour,
  refusePull,
  refuseRelease,
  start,
  wayOut,
  wind,
} from "../src/rules/game.ts";
import { walk } from "../src/rules/table.ts";
import type { Board, Cell, Move, State } from "../src/rules/types.ts";
import { board, petals, spool, thread } from "./boards.ts";

const after = (on: Board, ...moves: Move[]): State =>
  moves.reduce((state, move) => {
    expect(isLegal(on, state, move)).toBe(true);
    return play(on, state, move).state;
  }, start(on));

describe("spools", () => {
  it("join two threads of the same color, one on the other", () => {
    expect(wind(spool([0, 2]), { color: 0, length: 3 })).toEqual(spool([0, 5]));
    expect(wind(spool([0, 2]), { color: 1, length: 3 })).toEqual(
      spool([0, 2], [1, 3]),
    );
  });

  it("let go only when they are of one color", () => {
    const level = board({ spools: [spool([0, 1], [1, 5]), []] });
    expect(refuseRelease(level, start(level), 0)).toBe("mixed");
    const state = after(level, { type: "pour", from: 0, to: 1 });
    expect(refuseRelease(level, state, 0)).toBeNull();
  });

  it("take a thread only if it fits", () => {
    const level = board({ spools: [spool([0, 8]), spool([1, 5])] });
    expect(refusePour(level, start(level), 1, 0)).toBe("spool-full");
    expect(refusePour(level, start(level), 0, 0)).toBe("same-spool");
  });
});

describe("hoop", () => {
  it("takes a thread only if there are seats for all of it", () => {
    const level = board({
      hoopSeats: 6,
      spools: [spool([1, 5]), spool([2, 2])],
    });
    const state = after(level, { type: "release", spool: 0 });
    expect(state.hoop).toEqual(spool([1, 5]));
    expect(refuseRelease(level, state, 1)).toBe("hoop-full");
  });

  it("fills the petals from the heart, each after those it rests on", () => {
    const flower = petals([1, 0], [5, 1], [5, 0]);
    const nothing = flower.map(() => false);
    // blue has to wait for the heart
    expect(bloom(flower, spool([1, 5]), nothing).opened).toEqual([]);
    const { opened, hoop } = bloom(flower, spool([1, 3], [0, 6]), nothing);
    // the heart, three blue petals and the yellow ones that rest on those
    expect(opened).toEqual([0, 1, 2, 3, 6, 7, 8]);
    expect(hoop).toEqual(spool([0, 2]));
  });
});

describe("table", () => {
  const cells: readonly Cell[] = [
    [0, 3],
    [1, 3],
    [2, 3],
  ];

  it("lets a thread out by its nearest end, around the others", () => {
    const level = board({
      threads: [
        thread(1, 0, cells),
        thread(2, 1, [
          [2, 1],
          [3, 1],
          [4, 1],
        ]),
      ],
    });
    const state = start(level);
    expect(wayOut(level, state, state.threads[0]!, 0)).toEqual([
      [0, 3],
      [0, 2],
      [0, 1],
      [0, 0],
      [1, 0],
    ]);
  });

  it("finds no way when the others close it", () => {
    const wall = Array.from({ length: 5 }, (_, x): Cell => [x, 1]);
    const level = board({ threads: [thread(1, 0, cells), thread(2, 1, wall)] });
    const state = start(level);
    expect(wayOut(level, state, state.threads[0]!, 0)).toBeNull();
    expect(wayOut(level, state, state.threads[1]!, 0)).not.toBeNull();
  });

  it("lets a thread step where its own tail has just been", () => {
    const ring = thread(1, 0, [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    const level = board({ threads: [ring] });
    const step: Cell[] = [
      [0, 1],
      [0, 0],
    ];
    expect(walk(level, level.threads, ring, step)).toEqual([
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ]);
    // but not on the rest of itself
    expect(
      walk(level, level.threads, ring, [
        [0, 1],
        [1, 1],
      ]),
    ).toBeNull();
  });

  it("refuses ways that jump, cross or leave the table", () => {
    const level = board({
      threads: [
        thread(1, 0, cells),
        thread(2, 1, [
          [3, 3],
          [4, 3],
        ]),
      ],
    });
    const slide = (...way: Cell[]): boolean =>
      isLegal(level, start(level), { type: "slide", thread: 1, way });
    expect(slide([2, 3], [2, 2])).toBe(true);
    expect(slide([2, 3], [2, 1])).toBe(false);
    expect(slide([2, 3], [3, 3])).toBe(false);
    expect(slide([2, 3], [2, 4])).toBe(false);
    expect(slide([1, 3], [1, 2])).toBe(false);
  });

  it("does not let a frayed end through an eyelet", () => {
    const level = board({
      threads: [thread(1, 0, cells, { frayed: [true, false] })],
    });
    const state = start(level);
    const pull = (way: Cell[]): boolean =>
      isLegal(level, state, { type: "pull", thread: 1, spool: 0, way });
    const up = (x: number): Cell[] => [
      [x, 3],
      [x, 2],
      [x, 1],
      [x, 0],
    ];
    expect(pull([...up(0), [1, 0]])).toBe(false);
    expect(pull([...up(2), [1, 0]])).toBe(true);
  });

  it("ties a frayed thread to another of its color", () => {
    const level = board({
      threads: [
        thread(1, 0, cells, { frayed: [true, true] }),
        thread(2, 0, [
          [4, 2],
          [4, 1],
        ]),
      ],
    });
    const state = start(level);
    expect(refusePull(level, state, state.threads[0]!, 0)).toBe("frayed");
    const tied = after(level, {
      type: "graft",
      thread: 1,
      into: 2,
      way: [
        [2, 3],
        [3, 3],
        [4, 3],
        [4, 2],
      ],
    });
    expect(tied.threads).toHaveLength(1);
    const [one] = tied.threads;
    expect(one!.cells).toEqual([
      [2, 3],
      [3, 3],
      [4, 3],
      [4, 2],
      [4, 1],
    ]);
    // it leaves by the end that was not frayed
    expect(one!.frayed).toEqual([true, false]);
    expect(wayOut(level, tied, one!, 1)?.[0]).toEqual([4, 1]);
  });

  it("holds a thread until the color of its button is done", () => {
    const level = board({
      spools: [spool([0, 1]), []],
      threads: [thread(1, 1, cells, { button: 0 })],
    });
    const state = start(level);
    expect(isHeld(level, state, state.threads[0]!)).toBe(true);
    expect(refusePull(level, state, state.threads[0]!, 0)).toBe("held");
    const freed = after(level, { type: "release", spool: 0 });
    expect(refusePull(level, freed, freed.threads[0]!, 0)).toBeNull();
  });

  it("lifts the veil when there is a way out", () => {
    const wall = Array.from({ length: 5 }, (_, x): Cell => [x, 1]);
    const level = board({
      threads: [thread(1, 0, cells, { veiled: true }), thread(2, 1, wall)],
    });
    const state = start(level);
    expect(isVeiled(level, state, state.threads[0]!)).toBe(true);
    const way = wayOut(level, state, state.threads[1]!, 0)!;
    const open = after(level, { type: "pull", thread: 2, spool: 0, way });
    expect(isVeiled(level, open, open.threads[0]!)).toBe(false);
  });

  it("keeps an eyelet for its color", () => {
    const level = board({
      eyelets: [
        { x: 1, color: 2 },
        { x: 3, color: null },
      ],
      threads: [thread(1, 0, cells)],
    });
    const state = start(level);
    expect(refusePull(level, state, state.threads[0]!, 0)).toBe("eyelet-color");
    expect(refusePull(level, state, state.threads[0]!, 1)).toBeNull();
  });
});

it("knows when only stepping back helps", () => {
  const level = board({
    hoopSeats: 5,
    rows: 0,
    eyelets: [],
    spools: [spool([1, 5]), spool([0, 1], [1, 11])],
  });
  expect(isStuck(level, start(level))).toBe(false);
  const state = after(level, { type: "release", spool: 0 });
  expect(isStuck(level, state)).toBe(false);
  const tight = board({
    ...level,
    spools: [spool([1, 6]), spool([0, 1], [1, 7])],
  });
  expect(isStuck(tight, start(tight))).toBe(true);
});
