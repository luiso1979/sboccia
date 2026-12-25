import type { LevelId } from "../generator/garden.ts";
import { levelFrom, type Find, type Level } from "../generator/level.ts";
import { PER_CHAPTER } from "../generator/plan.ts";
import { READY } from "../generator/ready.ts";
import type { Board, Move, State } from "../rules/types.ts";
import type { Hint } from "../solver/hint.ts";
import type { Answer, Task } from "../worker/studio.worker.ts";
import { findOf, getSave, keepFind } from "./save.ts";

/** A worker that does one task at a time, in order. */
class Bench {
  #worker: Worker | null = null;
  #last: Promise<unknown> = Promise.resolve();

  run<T extends Task>(task: T): Promise<Answer<T>> {
    const next = this.#last.then(
      () =>
        new Promise<Answer<T>>((resolve, reject) => {
          const worker = (this.#worker ??= new Worker(
            new URL("../worker/studio.worker.ts", import.meta.url),
            { type: "module" },
          ));
          worker.onmessage = ({ data }: MessageEvent<Answer<T>>) => {
            resolve(data);
          };
          worker.onerror = (event) => {
            worker.terminate();
            this.#worker = null;
            reject(new Error(event.message || "The worker did not start"));
          };
          worker.postMessage(task);
        }),
    );
    this.#last = next.catch(() => undefined);
    return next;
  }
}

// what is being waited for goes ahead of what is made for later
const now = new Bench();
const later = new Bench();

/** The first levels were looked for once and for all. */
function readyFind(id: LevelId): Find | undefined {
  if (typeof id === "string") return undefined;
  const chapter = READY[Math.floor((id - 1) / PER_CHAPTER)];
  const find = chapter?.split(" ")[(id - 1) % PER_CHAPTER]?.split(".");
  return (
    find && { attempt: parseInt(find[0]!, 36), par: parseInt(find[1]!, 36) }
  );
}

const underway = new Map<LevelId, Promise<Level>>();

function make(bench: Bench, id: LevelId): Promise<Level> {
  const known = readyFind(id) ?? findOf(getSave(), id);
  const ready = known && levelFrom(id, known);
  if (ready) return Promise.resolve(ready);
  let level = underway.get(id);
  if (!level) {
    level = bench
      .run({ type: "find", id })
      .then((find) => {
        keepFind(id, find);
        return levelFrom(id, find)!;
      })
      .finally(() => underway.delete(id));
    underway.set(id, level);
  }
  return level;
}

/** Makes a level, or takes it out of the drawer. */
export const prepare = (id: LevelId): Promise<Level> => make(now, id);

/** Makes a level that will soon be wanted. */
export function prepareAhead(id: LevelId): void {
  // if it fails it will be made, and complained about, when it is time
  make(later, id).catch(() => undefined);
}

export const askHint = (
  board: Board,
  states: readonly State[],
  wanted?: Move["type"],
): Promise<Hint> => now.run({ type: "hint", board, states, wanted });
