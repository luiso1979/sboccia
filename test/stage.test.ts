import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Stage, type Act } from "../src/game/stage.ts";

let now = 0;
let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  now = 0;
  frames = [];
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) =>
    frames.push(frame),
  );
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** Lets time pass, sixty frames a second. */
function pass(milliseconds: number): void {
  for (const end = now + milliseconds; now < end;) {
    now += 16;
    const due = frames;
    frames = [];
    for (const frame of due) frame(now);
  }
}

describe("stage", () => {
  const log: string[] = [];
  const act = (name: string, on: string[], duration = 160): Act => ({
    duration,
    on,
    seek: () => undefined,
    cues: [{ at: 0, run: () => log.push(`${name} starts`) }],
    end: () => log.push(`${name} ends`),
  });
  beforeEach(() => {
    log.length = 0;
  });

  it("runs together acts on different things, in turn those on the same", () => {
    const stage = new Stage(() => undefined);
    stage.start(act("a", ["spool"]));
    stage.start(act("b", ["hoop"]));
    stage.follow(act("c", ["spool"]));
    pass(500);
    expect(log).toEqual([
      "a starts",
      "b starts",
      "a ends",
      "b ends",
      "c starts",
      "c ends",
    ]);
  });

  it("hurries whoever is in the way of a new move", () => {
    const stage = new Stage(() => undefined);
    stage.start(act("slow", ["hoop"], 1000));
    stage.follow(act("consequence", ["hoop"], 1000));
    pass(100);
    stage.start(act("next", ["hoop"], 100));
    pass(560);
    expect(log.at(-1)).toBe("next ends");
  });

  it("stops asking for frames when there is nothing to move", () => {
    const stage = new Stage(() => undefined);
    stage.start(act("a", ["spool"]));
    pass(500);
    expect(frames).toHaveLength(0);
  });

  it("takes everything to its end without the sounds", () => {
    const stage = new Stage(() => undefined);
    stage.start(act("a", ["spool"]));
    stage.start(act("b", ["spool"]));
    stage.finish();
    expect(log).toEqual(["a ends", "b ends"]);
  });

  it("can go back", () => {
    const stage = new Stage(() => undefined);
    const seen: number[] = [];
    stage.start({ duration: 100, on: [], seek: (t) => seen.push(t) }, true);
    pass(200);
    expect(seen[0]).toBe(100);
    expect(seen.at(-1)).toBe(0);
    expect([...seen].sort((a, b) => b - a)).toEqual(seen);
  });
});
