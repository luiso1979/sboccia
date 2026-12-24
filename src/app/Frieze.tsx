import { memo } from "react";

const STITCH = 5;
const LENGTH = 66;
/** Eight stitches that repeat, one row under the other. */
const PATTERN = ["x...x...", ".x.x.x.x", "..x...x."];

const crosses = PATTERN.flatMap((row, y) =>
  Array.from({ length: LENGTH }, (_, x) =>
    row[x % row.length] === "x"
      ? `M${x * STITCH + 0.7} ${y * STITCH + 0.7}l3.6 3.6m0-3.6l-3.6 3.6`
      : "",
  ),
).join("");

/** A border in cross stitch. */
export const Frieze = memo(function Frieze() {
  return (
    <svg
      className="frieze"
      viewBox={`0 0 ${LENGTH * STITCH} ${PATTERN.length * STITCH}`}
      aria-hidden="true"
    >
      <path d={crosses} />
    </svg>
  );
});
