import { start, wayOut } from "../rules/game.ts";
import type { Board, Move } from "../rules/types.ts";
import { Solver } from "../solver/solver.ts";
import { deal } from "./deal.ts";
import { Dice } from "./dice.ts";
import type { Flower } from "./flower.ts";
import { flowerOf, planFor, seedOf, type LevelId } from "./garden.ts";
import { soften, type Plan } from "./plan.ts";

export interface Level {
  readonly id: LevelId;
  readonly flower: Flower;
  readonly board: Board;
  /** Moves of the shortest solution known, without sliding threads around. */
  readonly par: number;
}

/**
 * What is needed to deal the same board again without looking for it: which
 * attempt was chosen, and how many moves it takes.
 */
export interface Find {
  readonly attempt: number;
  readonly par: number;
}

/** Good boards to compare, and boards dealt before settling for fewer. */
const ENOUGH = 14;
const PATIENCE = 60;
/** Attempts before the plan is made easier. */
const STUBBORN = 400;
/** Games of the careless player that measures how easy a board is. */
const GAMES = 160;
/** Close enough to the wanted ease to stop looking: see `gap`. */
const CLOSE = 1.12;

/** Small changes to the plan, in turn, to have more to choose from. */
const NUDGES: readonly (readonly [seats: number, threads: number])[] = [
  [0, 0],
  [2, 0],
  [0, 1],
  [-2, 0],
  [0, -1],
];

function planOfAttempt(plan: Plan, attempt: number): Plan {
  const [seats, threads] = NUDGES[attempt % NUDGES.length]!;
  const soft = soften(plan, Math.floor(attempt / STUBBORN));
  return {
    ...soft,
    hoopSeats: Math.max(12, soft.hoopSeats + seats),
    wound: soft.sorted ? soft.wound : Math.max(2, soft.wound + threads),
  };
}

function dealAttempt(
  id: LevelId,
  attempt: number,
): { board: Board | null; dice: Dice } {
  const dice = new Dice(...seedOf(id), 0xb0a, attempt);
  const plan = planOfAttempt(planFor(id), attempt);
  return { board: deal(dice, flowerOf(id).petals, plan), dice };
}

export function levelFrom(id: LevelId, { attempt, par }: Find): Level | null {
  const { board } = dealAttempt(id, attempt);
  return board && { id, flower: flowerOf(id), board, par };
}

/** Distance between two rates: 2% and 4% differ like 40% and 57%. */
function gap(a: number, b: number): number {
  const odds = (rate: number): number => {
    const p = Math.min(Math.max(rate, 0.004), 0.996);
    return p / (1 - p);
  };
  return odds(a) > odds(b) ? odds(a) / odds(b) : odds(b) / odds(a);
}

export interface Survey extends Find {
  readonly ease: number;
  readonly dealt: number;
  readonly solved: number;
}

/**
 * Looks for the board that suits the level best: deals many, keeps those the
 * solver can finish and takes the one nearest to the difficulty of the plan.
 */
export function findLevel(id: LevelId): Survey {
  const plan = planFor(id);
  let best: { attempt: number; ease: number; moves: number } | null = null;
  let bestGap = Infinity;
  let solved = 0;
  let dealt = 0;
  for (
    let attempt = 0;
    !best || (solved < ENOUGH && dealt < PATIENCE && bestGap > CLOSE);
    attempt++
  ) {
    const { board, dice } = dealAttempt(id, attempt);
    if (!board) continue;
    dealt++;
    const solver = new Solver(board, start(board));
    const { status, moves } = solver.solve(8000, 1.25);
    if (status !== "solved" || !isWorthPlaying(board, plan, moves)) continue;
    solved++;
    const ease = solver.casualWins(GAMES, dice.next);
    const distance = gap(ease, plan.ease / 100);
    if (distance < bestGap) {
      best = { attempt, ease, moves: moves.length };
      bestGap = distance;
    }
  }
  const { attempt, ease, moves } = best;
  const board = dealAttempt(id, attempt).board!;
  const shortest = new Solver(board, start(board)).solve(40000);
  const par = shortest.status === "solved" ? shortest.moves.length : moves;
  return { attempt, par, ease, dealt, solved };
}

/** Leaves out boards where some part of the game would have nothing to do. */
function isWorthPlaying(
  board: Board,
  plan: Plan,
  moves: readonly Move[],
): boolean {
  const pours = moves.filter((m) => m.type === "pour").length;
  if (!plan.sorted && !plan.loose && !pours) return false;
  if (plan.loose < 3) return true;
  if (plan.ease < 70 && !pours) return false;
  const state = start(board);
  const stuck = board.threads.filter(
    (t) => !board.eyelets.some((_, i) => wayOut(board, state, t, i)),
  ).length;
  return stuck >= (plan.loose >= 6 && plan.ease < 60 ? 3 : 1);
}
