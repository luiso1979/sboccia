/** Plucked strings, made on the spot: no files to load. */
export class Sound {
  #context: AudioContext | null = null;
  #out: GainNode | null = null;
  enabled: boolean;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  /** Browsers want a touch before the first sound. */
  wake(): void {
    if (!this.enabled) return;
    if (!this.#context) {
      if (typeof AudioContext === "undefined") return;
      const context = new AudioContext();
      const soften = context.createBiquadFilter();
      soften.type = "lowpass";
      soften.frequency.value = 3200;
      this.#out = context.createGain();
      this.#out.gain.value = 0.5;
      this.#out.connect(soften).connect(context.destination);
      this.#context = context;
    }
    if (this.#context.state !== "running")
      void this.#context.resume().catch(() => undefined);
  }

  /** A stitch in place: a scale that climbs with the cascade. */
  petal(index: number): void {
    // up two octaves, then back and forth at the top
    const top = SCALE.length - 1;
    const lap = index <= top ? index : top - Math.abs(((index - top) % 8) - 4);
    this.#pluck(SCALE[lap]!, 0.2, 0.9);
    buzz(5);
  }

  /** One more turn on the spool. */
  turn(index: number): void {
    this.#pluck(196 + (index % 3) * 9, 0.035, 0.09, "triangle");
  }

  release(): void {
    this.#pluck(SCALE[0]! / 2, 0.16, 0.7);
  }

  tie(): void {
    this.#pluck(SCALE[2]!, 0.14, 0.4);
    this.#pluck(SCALE[4]!, 0.14, 0.6, "sine", 0.08);
    buzz(12);
  }

  pop(): void {
    this.#pluck(880, 0.12, 0.12, "triangle");
    this.#pluck(SCALE[5]!, 0.12, 0.5, "sine", 0.06);
    buzz(12);
  }

  refuse(): void {
    this.#pluck(110, 0.22, 0.16);
    buzz(18);
  }

  bloom(): void {
    [0, 2, 4, 5, 7, 9].forEach((note, i) => {
      this.#pluck(SCALE[note]!, 0.17, 1.9, "sine", i * 0.085);
    });
    buzz(30);
  }

  #pluck(
    frequency: number,
    volume: number,
    length: number,
    type: OscillatorType = "sine",
    delay = 0,
  ): void {
    if (!this.enabled || this.#context?.state !== "running") return;
    const start = this.#context.currentTime + delay;
    for (const [harmonic, share] of [
      [1, 1],
      [2, 0.28],
      [3, 0.08],
    ] as const) {
      const string = this.#context.createOscillator();
      const gain = this.#context.createGain();
      string.type = type;
      string.frequency.value = frequency * harmonic;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * share, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length / harmonic);
      string.connect(gain).connect(this.#out!);
      string.start(start);
      string.stop(start + length + 0.05);
    }
  }
}

/** Two octaves without wrong notes. */
const SCALE = [
  293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99, 880, 987.77,
  1174.66,
];

/** Android only: Safari has no vibration. */
function buzz(milliseconds: number): void {
  navigator.vibrate?.(milliseconds);
}
