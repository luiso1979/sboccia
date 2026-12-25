/*
 * Makes a range of levels and prints what they are like, to see how difficulty
 * grows after a change to the plans: pnpm curve [from] [to] [step]
 */
import { planFor } from "../src/generator/garden.ts";
import { findLevel, levelFrom } from "../src/generator/level.ts";
import { start } from "../src/rules/game.ts";
import { Solver } from "../src/solver/solver.ts";

const [from = 1, to = 72, step = 1] = process.argv.slice(2).map(Number);

const OBSTACLES = {
  frayed: "sfilacciati",
  knots: "da legare",
  colorEyelets: "asola colorata",
  buttons: "bottoni",
  veils: "velati",
} as const;

console.log(
  "livello  fiore                    petali  fili  posti  mosse  a caso (voluto)    tempo",
);
let failures = 0;
for (let id = from; id <= to; id += step) {
  const began = performance.now();
  const find = findLevel(id);
  const time = performance.now() - began;
  const { flower, board, par } = levelFrom(id, find)!;
  const { threads, eyelets } = board;
  const both = threads.filter((t) => t.frayed.every(Boolean)).length;
  const counts = {
    frayed: threads.filter((t) => t.frayed.includes(true)).length - both,
    knots: both,
    colorEyelets: eyelets.filter((e) => e.color !== null).length,
    buttons: threads.filter((t) => t.button !== null).length,
    veils: threads.filter((t) => t.veiled).length,
  };
  const { status } = new Solver(board, start(board)).solve(200_000, 1.25);
  if (status !== "solved") failures++;
  const obstacles = Object.entries(OBSTACLES).flatMap(([key, name]) => {
    const count = counts[key as keyof typeof OBSTACLES];
    return count ? [`${count} ${name}`] : [];
  });
  const percent = (rate: number): string =>
    `${rate < 1 ? rate.toFixed(3) : rate.toFixed(1)}%`.padStart(6);
  console.log(
    String(id).padStart(7),
    ` ${flower.name.padEnd(24)}`,
    String(flower.petals.length).padStart(5),
    `${board.spools.flat().length}+${board.threads.length}`.padStart(6),
    String(board.hoopSeats).padStart(6),
    String(par).padStart(6),
    `${percent(find.ease * 100)} (${percent(planFor(id).ease)})`,
    `${time.toFixed(0)} ms`.padStart(8),
    status === "solved" ? "" : "NON RISOLTO",
    obstacles.join(", "),
  );
}
if (failures) {
  console.error(`${failures} livelli senza soluzione`);
  process.exit(1);
}
