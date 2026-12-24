import type { LevelId } from "../generator/garden.ts";
import { findLevel, type Find } from "../generator/level.ts";
import type { Board, Move, State } from "../rules/types.ts";
import { hintFor, type Hint } from "../solver/hint.ts";

/** What takes too long to be done while the screen moves. */
export type Task =
  | { readonly type: "find"; readonly id: LevelId }
  | {
      readonly type: "hint";
      readonly board: Board;
      readonly states: readonly State[];
      readonly wanted?: Move["type"] | undefined;
    };

export type Answer<T extends Task> = T["type"] extends "find" ? Find : Hint;

export function carryOut(task: Task): Find | Hint {
  if (task.type === "hint")
    return hintFor(task.board, task.states, task.wanted);
  const { attempt, par } = findLevel(task.id);
  return { attempt, par };
}

addEventListener("message", ({ data }: MessageEvent<Task>) => {
  postMessage(carryOut(data));
});
