/*
 * Looks for the first levels once and for all and writes them down in
 * src/generator/ready.ts, so that no phone has to: pnpm ready [levels].
 * To be run again whenever a change makes other levels. It takes a while.
 */
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";
import { findLevel, type Find } from "../src/generator/level.ts";
import { PER_CHAPTER } from "../src/generator/plan.ts";

interface Share {
  readonly first: number;
  readonly step: number;
  readonly last: number;
}

/** One line per chapter, `attempt.par` for each level, in base 36. */
function write(finds: readonly Find[]): string {
  const lines: string[] = [];
  for (let i = 0; i < finds.length; i += PER_CHAPTER)
    lines.push(
      finds
        .slice(i, i + PER_CHAPTER)
        .map(
          ({ attempt, par }) => `${attempt.toString(36)}.${par.toString(36)}`,
        )
        .join(" "),
    );
  return `/* Written by scripts/ready.ts: do not change by hand. */
export const READY: readonly string[] = [
${lines.map((line) => `  "${line}",\n`).join("")}];
`;
}

if (!isMainThread) {
  const { first, step, last } = workerData as Share;
  for (let id = first; id <= last; id += step)
    parentPort!.postMessage({ id, find: findLevel(id) });
} else {
  const last = Number(process.argv[2] ?? 1008);
  const finds: Find[] = [];
  const step = availableParallelism();
  let made = 0;
  await Promise.all(
    Array.from({ length: step }, (_, i) => {
      const share: Share = { first: i + 1, step, last };
      const worker = new Worker(new URL(import.meta.url), {
        workerData: share,
      });
      worker.on("message", ({ id, find }: { id: number; find: Find }) => {
        finds[id - 1] = find;
        if (++made % 50 === 0) console.log(`${made} di ${last}`);
      });
      return new Promise((resolve, reject) => {
        worker.on("exit", resolve).on("error", reject);
      });
    }),
  );
  writeFileSync(
    new URL("../src/generator/ready.ts", import.meta.url),
    write(finds),
  );
}
