import { describe, expect, it } from "vitest";
import { Grip } from "../src/game/grip.ts";
import { start } from "../src/rules/game.ts";
import { walk } from "../src/rules/table.ts";
import type { Cell } from "../src/rules/types.ts";
import { board, thread } from "./boards.ts";

const mine = thread(1, 0, [
  [0, 3],
  [1, 3],
  [2, 3],
]);
const wall = thread(2, 1, [
  [3, 1],
  [3, 2],
  [3, 3],
]);
const level = board({ threads: [mine, wall] });
const grab = (lead: 0 | 1 = 1): Grip =>
  new Grip(level, start(level), mine, lead);

describe("grip", () => {
  it("follows the finger around the other threads", () => {
    const grip = grab();
    grip.aim([4, 3]);
    expect(grip.headCell).toEqual([4, 3]);
    expect(grip.way).toHaveLength(9);
    expect(walk(level, level.threads, mine, grip.way)).toEqual(grip.body);
  });

  it("winds back along the way it came", () => {
    const grip = grab();
    grip.aim([2, 0]);
    grip.aim([2, 2]);
    expect(grip.way).toEqual([
      [2, 3],
      [2, 2],
    ]);
    grip.aim([2, 3]);
    expect(grip.hasMoved).toBe(false);
    expect(grip.body).toEqual(mine.cells);
  });

  it("goes as near as it can when there is no way", () => {
    const closed = board({
      threads: [
        mine,
        thread(
          2,
          1,
          Array.from({ length: 5 }, (_, x): Cell => [x, 1]),
        ),
      ],
    });
    const grip = new Grip(closed, start(closed), mine, 1);
    grip.aim([4, 0]);
    expect(grip.headCell).toEqual([4, 2]);
  });

  it("can be held by the other end", () => {
    const grip = grab(0);
    grip.aim([0, 1]);
    expect(grip.way[0]).toEqual([0, 3]);
    expect(grip.body).toEqual([
      [0, 3],
      [0, 2],
      [0, 1],
    ]);
  });

  it("reaches the end of another thread from the side", () => {
    const grip = grab();
    expect(grip.reach([3, 1])).toBe(true);
    expect(grip.headCell).toEqual([2, 1]);
  });

  it("moves its head a little at a time", () => {
    const grip = grab();
    grip.aim([2, 0]);
    expect(grip.step(16)).toBe(false);
    expect(grip.head).toBeGreaterThan(2);
    for (let i = 0; i < 100; i++) grip.step(16);
    expect(grip.head).toBe(grip.goal);
  });
});
