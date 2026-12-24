import type { Board, Cell } from "../rules/types.ts";
import {
  CLAMP,
  FLANGE,
  RIM,
  SPOOL_HALF,
  TURN_HEIGHT,
} from "../theme/embroidery.ts";
import type { Point } from "../theme/shapes.ts";

/**
 * Where everything goes. The measures are those of the drawing the look was
 * chosen on, a phone of 390 x 844; one scale brings them to the others.
 */
export interface Layout {
  readonly width: number;
  readonly height: number;
  /** 1 on the phone of the drawing. */
  readonly scale: number;
  readonly hoop: Point & { readonly radius: number };
  /** Middle of the base of each spool. */
  readonly spools: readonly Point[];
  readonly spoolScale: number;
  readonly eyelets: readonly Point[];
  /** Top left corner of the table. */
  readonly table: Point;
  readonly cell: number;
  /** Middle of the round buttons beside the hoop. */
  readonly undo: Point;
  readonly hint: Point;
}

const HOOP = 116;
const CELL = 48;
/** From the rim of the hoop to the top of the spools, wide and tight. */
const GAP = 39;
const TIGHT_GAP = 10;
/** From the base of the spools to the table, with the eyelets in between. */
const EYELETS = 36;

const spoolHeight = (turns: number): number =>
  turns * TURN_HEIGHT + FLANGE * 2 + 1;

/** Room for the title and the way back. */
export const BAR = 48;
const BOTTOM = 10;
const SIDE = 12;

export function layoutFor(board: Board, width: number, height: number): Layout {
  const turns = board.spoolTurns;
  const wide = width > height * 1.05 && height < 620;
  return wide
    ? sideBySide(board, turns, width, height)
    : stacked(board, turns, width, height);
}

function stacked(
  board: Board,
  turns: number,
  width: number,
  height: number,
): Layout {
  const rows = Math.max(board.rows, 6);
  const room = height - BAR - BOTTOM;
  const hoopHeight = CLAMP + (HOOP + RIM) * 2;
  const fixed = hoopHeight + spoolHeight(turns) + EYELETS + rows * CELL;
  const byWidth = Math.min(
    (width - SIDE * 2) / (board.cols * CELL),
    (width - 124) / (HOOP * 2 + RIM * 2),
  );
  // gives up the empty space first, then makes everything smaller
  const scale = Math.min(1.25, byWidth, room / (fixed + TIGHT_GAP));
  const spare = Math.max(0, room - (fixed + TIGHT_GAP) * scale);
  const gap = Math.min(GAP * scale, TIGHT_GAP * scale + spare * 0.6);
  const above = Math.min((spare - (gap - TIGHT_GAP * scale)) * 0.4, 40 * scale);
  const radius = HOOP * scale;
  const hoop = {
    x: width / 2,
    y: BAR + above + CLAMP * scale + radius + RIM * scale,
    radius,
  };
  const top = hoop.y + radius + RIM * scale;
  const cell = CELL * scale;
  // in the corners the round hoop leaves free
  const beside = radius + (RIM + 24) * scale;
  const buttons = {
    undo: { x: Math.max(34, hoop.x - beside), y: top - 15 * scale },
    hint: { x: Math.min(width - 34, hoop.x + beside), y: top - 15 * scale },
  };
  const common = { width, height, scale, hoop, cell, ...buttons };
  const table = {
    x: (width - board.cols * cell) / 2,
    y: top + gap + (spoolHeight(turns) + EYELETS) * scale,
  };
  if (!board.rows)
    return {
      ...common,
      table,
      eyelets: [],
      ...shelves(board.spools.length, turns, scale, {
        left: 0,
        right: width,
        top: top + gap * 0.5,
        bottom: Math.min(height - BOTTOM, table.y + rows * cell),
      }),
    };
  return { ...common, table, ...overTable(board, turns, table, cell, scale) };
}

/** A phone on its side: the hoop on the left, the rest on the right. */
function sideBySide(
  board: Board,
  turns: number,
  width: number,
  height: number,
): Layout {
  const rows = Math.max(board.rows, 6);
  const tall = spoolHeight(turns) + EYELETS + rows * CELL;
  const scale = Math.min(
    (height - 20) / tall,
    (width / 2 - SIDE * 2) / (board.cols * CELL),
  );
  const radius = Math.min(
    (height - BAR - CLAMP - 16) / 2 - RIM * scale,
    width / 4 - RIM - 34,
    HOOP * 1.2,
  );
  const hoop = {
    x: width / 4 + 8,
    y: BAR + (height - BAR) / 2 + CLAMP / 2,
    radius,
  };
  const cell = CELL * scale;
  const left = width / 2 + (width / 2 - board.cols * cell) / 2;
  const top = (height - tall * scale) / 2;
  const table = {
    x: left,
    y: top + (spoolHeight(turns) + EYELETS) * scale,
  };
  const reach = radius + RIM * scale;
  const common = {
    width,
    height,
    scale,
    hoop,
    cell,
    table,
    undo: { x: hoop.x - reach + 2, y: hoop.y + reach - 14 },
    hint: { x: hoop.x + reach - 2, y: hoop.y + reach - 14 },
  };
  if (!board.rows)
    return {
      ...common,
      eyelets: [],
      ...shelves(board.spools.length, turns, scale, {
        left: width / 2,
        right: width,
        top,
        bottom: height - top,
      }),
    };
  return { ...common, ...overTable(board, turns, table, cell, scale) };
}

function overTable(
  board: Board,
  turns: number,
  table: Point,
  cell: number,
  scale: number,
): Pick<Layout, "spools" | "spoolScale" | "eyelets"> {
  const columns = board.eyelets.map(({ x }) => table.x + (x + 0.5) * cell);
  void turns;
  return {
    spools: columns.map((x) => ({ x, y: table.y - EYELETS * scale })),
    spoolScale: scale,
    eyelets: columns.map((x) => ({ x, y: table.y - 13 * scale })),
  };
}

/** Without a table the spools have its room, in one row or two. */
function shelves(
  count: number,
  turns: number,
  scale: number,
  area: { left: number; right: number; top: number; bottom: number },
): Pick<Layout, "spools" | "spoolScale"> {
  const rows = count <= 4 ? 1 : 2;
  const perRow = Math.ceil(count / rows);
  const width = area.right - area.left;
  const height = area.bottom - area.top;
  const spoolScale = Math.min(
    scale * 1.4,
    width / (perRow * SPOOL_HALF * 2 * 1.34 + 14),
    height / (rows * spoolHeight(turns) * 1.35),
  );
  const step = Math.min(width / perRow, SPOOL_HALF * 2 * spoolScale * 1.62);
  const tall = spoolHeight(turns) * spoolScale;
  const pitch = Math.min(height / rows, tall * 1.5);
  const first = area.top + (height - pitch * rows) / 2 + (pitch + tall) / 2;
  return {
    spoolScale,
    spools: Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, count - row * perRow);
      return {
        x:
          (area.left + area.right) / 2 +
          ((i % perRow) - (inRow - 1) / 2) * step,
        y: first + row * pitch - FLANGE * spoolScale,
      };
    }),
  };
}

export const centerOf = (layout: Layout, [x, y]: Cell): Point => ({
  x: layout.table.x + (x + 0.5) * layout.cell,
  y: layout.table.y + (y + 0.5) * layout.cell,
});
