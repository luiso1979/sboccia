import {
  isComplete,
  isLegal,
  play,
  start,
  type Outcome,
} from "../rules/game.ts";
import { leadingEnd, sameCell } from "../rules/table.ts";
import type { Board, Move, State } from "../rules/types.ts";

/** A game from its first move, with every step back. */
export class Session {
  readonly board: Board;
  readonly #moves: Move[] = [];
  readonly #states: State[];

  /** Moves made earlier are made again, as long as they are legal. */
  constructor(board: Board, moves: readonly Move[] = []) {
    this.board = board;
    this.#states = [start(board)];
    for (const move of moves) {
      if (!isLegal(board, this.state, move)) break;
      this.play(move);
    }
  }

  get state(): State {
    return this.#states[this.#states.length - 1]!;
  }

  /** All the states so far, the first one included. */
  get states(): readonly State[] {
    return this.#states;
  }

  get moves(): readonly Move[] {
    return this.#moves;
  }

  get isComplete(): boolean {
    return isComplete(this.state);
  }

  /** The move must be legal. */
  play(move: Move): Outcome {
    const whole = this.#joined(move);
    if (whole) {
      // still the same thread on its way: one move, not two
      this.#moves.pop();
      this.#states.pop();
      if (whole === "back") return { state: this.state, opened: [] };
      return this.play(whole);
    }
    const outcome = play(this.board, this.state, move);
    this.#moves.push(move);
    this.#states.push(outcome.state);
    return outcome;
  }

  /** Takes the last move back. */
  undo(): { readonly move: Move; readonly after: State } | null {
    const move = this.#moves.pop();
    if (!move) return null;
    return { move, after: this.#states.pop()! };
  }

  /**
   * A thread left halfway and then taken further by the same end; "back" when
   * it returns to where it was.
   */
  #joined(move: Move): Move | "back" | null {
    const last = this.#moves[this.#moves.length - 1];
    if (last?.type !== "slide" || !("way" in move)) return null;
    if (move.thread !== last.thread) return null;
    const before = this.#states[this.#states.length - 2]!.threads.find(
      (t) => t.id === last.thread,
    )!;
    const now = this.state.threads.find((t) => t.id === last.thread)!;
    const lead = leadingEnd(before, last.way);
    if (move.type === "slide") {
      const after = play(this.board, this.state, move).state.threads.find(
        (t) => t.id === last.thread,
      )!;
      if (after.cells.every((cell, i) => sameCell(cell, before.cells[i]!)))
        return "back";
    }
    if (leadingEnd(now, move.way) !== lead) return null;
    return { ...move, way: [...last.way, ...move.way.slice(1)] };
  }
}
