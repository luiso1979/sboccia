import { describe, expect, it } from "vitest";
import { layoutFor } from "../src/game/layout.ts";
import {
  FLANGE,
  RIM,
  SPOOL_HALF,
  TURN_HEIGHT,
} from "../src/theme/embroidery.ts";
import { board } from "./boards.ts";

const SCREENS: readonly [number, number][] = [
  [390, 763],
  [390, 664],
  [360, 560],
  [320, 480],
  [430, 850],
  [844, 340],
  [940, 900],
];
const eyelets = (...columns: number[]) =>
  columns.map((x) => ({ x, color: null }));

describe.each(SCREENS)("on a screen of %i by %i", (width, height) => {
  it.each([
    ["three spools over the table", [1, 3, 5]],
    ["four spools over the table", [0, 2, 4, 6]],
  ])("fits %s", (_, columns) => {
    const level = board({
      cols: 7,
      rows: 6,
      eyelets: eyelets(...columns),
      spools: columns.map(() => []),
    });
    const { hoop, spools, table, cell, scale } = layoutFor(
      level,
      width,
      height,
    );
    const reach = hoop.radius + RIM * scale;
    expect(hoop.x - reach).toBeGreaterThanOrEqual(0);
    expect(hoop.y - reach).toBeGreaterThanOrEqual(44);
    expect(table.x).toBeGreaterThanOrEqual(0);
    expect(table.x + cell * 7).toBeLessThanOrEqual(width);
    expect(table.y + cell * 6).toBeLessThanOrEqual(height);
    const top = spools[0]!.y - (12 * TURN_HEIGHT + FLANGE + 1) * scale;
    // under the hoop, or beside it
    if (hoop.x === width / 2) expect(top).toBeGreaterThan(hoop.y + reach);
    else expect(table.x).toBeGreaterThan(hoop.x + reach);
  });

  it.each([2, 3, 4, 5, 6, 7, 8])("fits %i spools without a table", (count) => {
    const level = board({
      cols: 7,
      rows: 0,
      eyelets: [],
      spools: Array.from({ length: count }, () => []),
    });
    const { spools, spoolScale } = layoutFor(level, width, height);
    const half = SPOOL_HALF * spoolScale;
    const tall = (12 * TURN_HEIGHT + FLANGE + 1) * spoolScale;
    spools.forEach(({ x, y }, i) => {
      expect(x - half).toBeGreaterThanOrEqual(0);
      expect(x + half).toBeLessThanOrEqual(width);
      expect(y + FLANGE * spoolScale).toBeLessThanOrEqual(height);
      for (const other of spools.slice(0, i))
        expect(
          Math.abs(other.x - x) >= half * 2 || Math.abs(other.y - y) >= tall,
        ).toBe(true);
    });
  });
});
