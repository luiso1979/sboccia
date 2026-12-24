/** Index into the theme palette. */
export type Color = number;

/** Column and row on the table; row 0 is the one next to the eyelets. */
export type Cell = readonly [x: number, y: number];

/**
 * One unit for everything: a stitch is one cell on the table, one turn on a
 * spool, one seat on the hoop and one petal of the flower.
 */
export interface Wound {
  readonly color: Color;
  readonly length: number;
}

export interface Thread {
  readonly id: number;
  readonly color: Color;
  /** From one end to the other. */
  readonly cells: readonly Cell[];
  /** A frayed end cannot go through an eyelet: [first cell, last cell]. */
  readonly frayed: readonly [boolean, boolean];
  /** Held still until every petal of this color is open. */
  readonly button: Color | null;
  /** The color shows only once the thread is free to leave the table. */
  readonly veiled: boolean;
}

export interface Eyelet {
  readonly x: number;
  /** The only color that may pass; null = any. */
  readonly color: Color | null;
}

export interface Petal {
  readonly id: number;
  /** 0 is the heart, then outwards. */
  readonly whorl: number;
  /** Degrees, clockwise from the top. */
  readonly angle: number;
  readonly color: Color;
  /** Petals this one rests on: they must be open first. Always lower ids. */
  readonly deps: readonly number[];
}

export interface Board {
  readonly petals: readonly Petal[];
  readonly hoopSeats: number;
  readonly spoolTurns: number;
  readonly cols: number;
  /** 0 when the level has no table. */
  readonly rows: number;
  /** One per spool, same order; empty when there is no table. */
  readonly eyelets: readonly Eyelet[];
  readonly spools: readonly (readonly Wound[])[];
  readonly threads: readonly Thread[];
}

export interface State {
  readonly threads: readonly Thread[];
  /** Bottom to top: only the last one can be used. */
  readonly spools: readonly (readonly Wound[])[];
  /** One entry per color, in order of arrival. */
  readonly hoop: readonly Wound[];
  /** By petal id. */
  readonly open: readonly boolean[];
}

/**
 * On the table a move is the way walked by one end of the thread: `way` starts
 * on the end that leads and the body follows.
 */
export type Move =
  /** A thread leaves the table through the eyelet of a spool. */
  | {
      readonly type: "pull";
      readonly thread: number;
      readonly spool: number;
      readonly way: readonly Cell[];
    }
  /** A thread is left somewhere else on the table. */
  | {
      readonly type: "slide";
      readonly thread: number;
      readonly way: readonly Cell[];
    }
  /**
   * A thread reaches another of its color and they become one, which keeps the
   * id of `into`. The way ends on the end of `into` it is tied to.
   */
  | {
      readonly type: "graft";
      readonly thread: number;
      readonly into: number;
      readonly way: readonly Cell[];
    }
  /** The top thread of a spool goes on another one. */
  | { readonly type: "pour"; readonly from: number; readonly to: number }
  /** A spool of a single color goes on the hoop. */
  | { readonly type: "release"; readonly spool: number };

/** Why a move is refused. */
export type Refusal =
  | "held"
  | "frayed"
  | "eyelet-color"
  | "spool-full"
  | "mixed"
  | "empty"
  | "hoop-full"
  | "same-spool"
  | "other-color"
  | "too-long"
  | "blocked";
