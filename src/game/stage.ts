/** Something that moves for a while. */
export interface Act {
  /** Milliseconds. */
  readonly duration: number;
  /** What it moves: acts on the same things wait for each other. */
  readonly on: readonly string[];
  /** Puts everything where it is after `t` milliseconds. */
  readonly seek: (t: number) => void;
  /** Sounds and the like: only when time flows, not when it jumps. */
  readonly cues?: readonly { readonly at: number; readonly run: () => void }[];
  readonly end?: () => void;
}

interface Turn {
  readonly act: Act;
  readonly backwards: boolean;
  /** A consequence of the act before: it does not push it. */
  readonly isPatient: boolean;
  t: number;
}

/** Called at every frame until it returns false. */
export type Ticker = (elapsed: number) => boolean;

/** Going back is quicker than going on, and whoever is in the way hurries. */
const BACK = 2;
const HURRY = 5;
/** Longest step in time: after a pause it goes on from where it was. */
const LEAP = 200;

/** Runs the acts and draws, only while there is something to draw. */
export class Stage {
  readonly #draw: () => void;
  readonly #running: Turn[] = [];
  readonly #waiting: Turn[] = [];
  readonly #tickers = new Set<Ticker>();
  #frame = 0;
  #last = 0;

  constructor(draw: () => void) {
    this.#draw = draw;
  }

  /** Starts an act; those on the same things hurry to get out of the way. */
  start(act: Act, backwards = false): void {
    this.#queue(act, backwards, false);
  }

  /** Starts an act once those on the same things are over, in their time. */
  follow(act: Act, backwards = false): void {
    this.#queue(act, backwards, true);
  }

  tick(ticker: Ticker): void {
    this.#tickers.add(ticker);
    this.redraw();
  }

  /** Takes everything to its end at once. */
  finish(): void {
    for (;;) {
      this.#admit();
      const [turn] = this.#running;
      if (!turn) break;
      this.#close(turn);
    }
    this.redraw();
  }

  /** Asks for a frame. */
  redraw(): void {
    if (this.#frame) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#step);
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#running.length = 0;
    this.#waiting.length = 0;
    this.#tickers.clear();
  }

  #queue(act: Act, backwards: boolean, isPatient: boolean): void {
    this.#waiting.push({ act, backwards, isPatient, t: 0 });
    this.#admit();
    this.redraw();
  }

  /** Lets in those that no longer have anyone before them. */
  #admit(): void {
    for (let i = 0; i < this.#waiting.length;) {
      const turn = this.#waiting[i]!;
      const before = [...this.#running, ...this.#waiting.slice(0, i)];
      if (before.some((other) => shares(other.act, turn.act))) {
        i++;
        continue;
      }
      this.#waiting.splice(i, 1);
      this.#running.push(turn);
      turn.t = turn.backwards ? turn.act.duration : 0;
      turn.act.seek(turn.t);
    }
  }

  #close(turn: Turn): void {
    const at = this.#running.indexOf(turn);
    if (at < 0) return;
    this.#running.splice(at, 1);
    turn.act.seek(turn.backwards ? 0 : turn.act.duration);
    turn.act.end?.();
  }

  readonly #step = (now: number): void => {
    this.#frame = 0;
    const elapsed = Math.min(Math.max(now - this.#last, 0), LEAP);
    this.#last = now;
    for (const turn of [...this.#running]) {
      const { act, backwards, t } = turn;
      const isInTheWay = this.#waiting.some(
        (other) => !other.isPatient && shares(other.act, act),
      );
      const step = elapsed * (backwards ? BACK : 1) * (isInTheWay ? HURRY : 1);
      if (backwards) {
        turn.t = t - step;
        if (turn.t <= 0) this.#close(turn);
        else act.seek(turn.t);
        continue;
      }
      turn.t = t + step;
      for (const { at, run } of act.cues ?? [])
        if (at >= t && at < turn.t) run();
      if (turn.t >= act.duration) this.#close(turn);
      else act.seek(turn.t);
    }
    this.#admit();
    for (const ticker of [...this.#tickers])
      if (!ticker(elapsed)) this.#tickers.delete(ticker);
    this.#draw();
    if (this.#running.length || this.#waiting.length || this.#tickers.size)
      this.redraw();
  };
}

const shares = (a: Act, b: Act): boolean => a.on.some((x) => b.on.includes(x));

export const clamp = (x: number, low = 0, high = 1): number =>
  Math.min(Math.max(x, low), high);

export const easeInOut = (t: number): number =>
  t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
