import { describe, expect, it } from "vitest";
import { Session } from "../src/game/session.ts";
import type { Cell, Move } from "../src/rules/types.ts";
import { board, spool, thread } from "./boards.ts";

const level = board({
  spools: [spool([0, 1]), []],
  threads: [
    thread(1, 1, [
      [0, 3],
      [1, 3],
      [2, 3],
    ]),
  ],
});
const slide = (...way: Cell[]): Move => ({ type: "slide", thread: 1, way });

describe("session", () => {
  it("goes back one move at a time", () => {
    const session = new Session(level);
    const first = session.state;
    session.play({ type: "release", spool: 0 });
    expect(session.undo()?.move).toEqual({ type: "release", spool: 0 });
    expect(session.state).toBe(first);
    expect(session.undo()).toBeNull();
  });

  it("counts a thread moved on twice as one move", () => {
    const session = new Session(level);
    session.play(slide([2, 3], [2, 2]));
    session.play(slide([2, 2], [2, 1]));
    expect(session.moves).toEqual([slide([2, 3], [2, 2], [2, 1])]);
    session.play({
      type: "pull",
      thread: 1,
      spool: 0,
      way: [
        [2, 1],
        [2, 0],
        [1, 0],
      ],
    });
    expect(session.moves).toHaveLength(1);
    expect(session.moves[0]).toMatchObject({ type: "pull", spool: 0 });
    session.undo();
    expect(session.state.threads[0]).toBe(level.threads[0]);
  });

  it("forgets a thread put back where it was", () => {
    const session = new Session(level);
    session.play(slide([2, 3], [3, 3]));
    session.play(slide([1, 3], [0, 3]));
    expect(session.moves).toEqual([]);
  });

  it("picks up a saved game, up to the first move that makes no sense", () => {
    const moves: Move[] = [
      { type: "release", spool: 0 },
      { type: "release", spool: 1 },
      slide([2, 3], [2, 2]),
    ];
    expect(new Session(level, moves).moves).toEqual(moves.slice(0, 1));
  });
});
