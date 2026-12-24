import { isLegal, play } from "../rules/game.ts";
import type { Board, Move, State } from "../rules/types.ts";
import { Solver } from "./solver.ts";

export type Hint =
  | { readonly type: "move"; readonly move: Move }
  /** No way on from here: how many moves to take back to find one. */
  | { readonly type: "back"; readonly count: number };

/** No less than what the generator spends: the start is always solved. */
const BUDGET = 16_000;

const solve = (board: Board, state: State): readonly Move[] =>
  new Solver(board, state).solve(BUDGET, 1.25).moves;

/**
 * The next move, or how far back there is one. `states` starts at the start;
 * with `wanted` a move of that kind comes first, if it does no harm.
 */
export function hintFor(
  board: Board,
  states: readonly State[],
  wanted?: Move["type"],
): Hint {
  for (let count = 0; count < states.length; count++) {
    const state = states[states.length - 1 - count]!;
    const moves = solve(board, state);
    const [first] = moves;
    if (!first) continue;
    if (count) return { type: "back", count };
    const apt = moves.find(
      (move) =>
        move.type === wanted &&
        isLegal(board, state, move) &&
        solve(board, play(board, state, move).state).length > 0,
    );
    return { type: "move", move: apt ?? first };
  }
  return { type: "back", count: states.length - 1 };
}
