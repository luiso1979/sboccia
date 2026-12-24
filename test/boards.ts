import { petalsOf, type Whorl } from "../src/generator/flower.ts";
import type { Board, Cell, Color, Thread, Wound } from "../src/rules/types.ts";

/** Whorls as counts and colors: `[1, 0], [5, 1]`, from the heart outwards. */
export const petals = (...whorls: readonly [number, ...Color[]][]) =>
  petalsOf(
    whorls.map(([count, ...colors]): Whorl => ({
      shape: "round",
      count,
      offset: 0,
      colors,
      from: 0,
      to: 0,
      width: 0,
    })),
  );

export const thread = (
  id: number,
  color: Color,
  cells: readonly Cell[],
  more: Partial<Thread> = {},
): Thread => ({
  id,
  color,
  cells,
  frayed: [false, false],
  button: null,
  veiled: false,
  ...more,
});

/** `[color, length]`, from the bottom of the spool. */
export const spool = (
  ...wounds: readonly [Color, number][]
): readonly Wound[] => wounds.map(([color, length]) => ({ color, length }));

export const board = (parts: Partial<Board>): Board => ({
  petals: petals([1, 0], [5, 1]),
  hoopSeats: 16,
  spoolTurns: 12,
  cols: 5,
  rows: 4,
  eyelets: [
    { x: 1, color: null },
    { x: 3, color: null },
  ],
  spools: [[], []],
  threads: [],
  ...parts,
});
