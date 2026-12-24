import { describe, expect, it } from "vitest";
import { deal, type Deal } from "../src/generator/deal.ts";
import { Dice } from "../src/generator/dice.ts";
import {
  isComplete,
  isLegal,
  play,
  refusePour,
  refusePull,
  refuseRelease,
  start,
  wayOut,
} from "../src/rules/game.ts";
import type { Board, Move, State } from "../src/rules/types.ts";
import { hintFor } from "../src/solver/hint.ts";
import { Solver } from "../src/solver/solver.ts";
import { board, petals, spool, thread } from "./boards.ts";

/** Tries everything, a move at a time, with the rules of the game alone. */
function shortest(level: Board): number | null {
  const key = (s: State): string =>
    JSON.stringify([s.threads.map((t) => t.id), s.spools, s.hoop, s.open]);
  const seen = new Set([key(start(level))]);
  let layer = [start(level)];
  for (let depth = 0; layer.length; depth++) {
    if (layer.some(isComplete)) return depth;
    const next: State[] = [];
    for (const state of layer)
      for (const move of movesFrom(level, state)) {
        const { state: then } = play(level, state, move);
        const name = key(then);
        if (seen.has(name)) continue;
        seen.add(name);
        next.push(then);
      }
    layer = next;
  }
  return null;
}

function movesFrom(level: Board, state: State): Move[] {
  const moves: Move[] = [];
  state.spools.forEach((_, i) => {
    if (!refuseRelease(level, state, i))
      moves.push({ type: "release", spool: i });
    state.spools.forEach((_, j) => {
      if (!refusePour(level, state, i, j))
        moves.push({ type: "pour", from: i, to: j });
    });
    if (!level.eyelets.length) return;
    for (const t of state.threads) {
      const way = !refusePull(level, state, t, i) && wayOut(level, state, t, i);
      if (way) moves.push({ type: "pull", thread: t.id, spool: i, way });
    }
  });
  return moves;
}

const follow = (level: Board, moves: readonly Move[]): State =>
  moves.reduce((state, move) => {
    expect(isLegal(level, state, move)).toBe(true);
    return play(level, state, move).state;
  }, start(level));

const SMALL: Deal = {
  hoopSeats: 8,
  spools: 3,
  wound: 4,
  sorted: false,
  loose: 0,
  frayed: 0,
  knots: 0,
  buttons: 0,
  colorEyelets: 0,
  veils: 0,
};

describe("solver", () => {
  it.each([
    ["spools", { ...SMALL }],
    ["a table", { ...SMALL, wound: 2, loose: 3 }],
    [
      "obstacles",
      { ...SMALL, wound: 2, loose: 3, frayed: 1, buttons: 1, colorEyelets: 1 },
    ],
  ])(
    "agrees with trying everything, on %s",
    (_, plan) => {
      const flower = petals([1, 0], [5, 1], [5, 2], [5, 0]);
      let solved = 0;
      let impossible = 0;
      for (let seed = 0; solved + impossible < 10; seed++) {
        const level = deal(new Dice(seed), flower, plan);
        if (!level) continue;
        const best = shortest(level);
        const { status, moves } = new Solver(level, start(level)).solve(1e6);
        expect(status).toBe(best === null ? "impossible" : "solved");
        if (best === null) impossible++;
        else {
          solved++;
          expect(moves).toHaveLength(best);
          expect(isComplete(follow(level, moves))).toBe(true);
        }
      }
      expect(solved).toBeGreaterThan(3);
    },
    30_000,
  );

  it("ties threads frayed at both ends when there is no other way", () => {
    const level = board({
      petals: petals([1, 0], [5, 0]),
      threads: [
        thread(
          1,
          0,
          [
            [0, 3],
            [1, 3],
            [2, 3],
          ],
          { frayed: [true, true] },
        ),
        thread(2, 0, [
          [4, 1],
          [4, 2],
          [4, 3],
        ]),
      ],
    });
    const { moves } = new Solver(level, start(level)).solve(1000);
    expect(moves.map((m) => m.type)).toEqual(["graft", "pull", "release"]);
    expect(isComplete(follow(level, moves))).toBe(true);
  });

  it("measures how easy a level is", () => {
    const easy = board({
      rows: 0,
      eyelets: [],
      spools: [spool([0, 1]), spool([1, 5])],
    });
    const solver = new Solver(easy, start(easy));
    expect(solver.casualWins(50, new Dice(1).next)).toBe(1);
  });
});

describe("hint", () => {
  const level = board({
    petals: petals([1, 0], [5, 1], [5, 2], [5, 0]),
    hoopSeats: 10,
    rows: 0,
    eyelets: [],
    spools: [spool([1, 5]), spool([2, 5]), spool([0, 6])],
  });

  it("shows a move that leads to the end", () => {
    const hint = hintFor(level, [start(level)]);
    expect(hint).toEqual({ type: "move", move: { type: "release", spool: 2 } });
  });

  it("says how far back to go from a dead end", () => {
    // the red ones have to wait and leave no room for the heart
    const first = start(level);
    const wrong = play(level, first, { type: "release", spool: 1 }).state;
    expect(hintFor(level, [first, wrong])).toEqual({ type: "back", count: 1 });
  });
});
