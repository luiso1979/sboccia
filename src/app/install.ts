import { useSyncExternalStore } from "react";
import { CLOTH } from "../theme/palette.ts";
import { isFramed } from "./framed.ts";

/** Chrome lets the page choose when to ask. */
interface Offer extends Event {
  prompt(): Promise<unknown>;
}

/**
 * How to put the game among the other apps: `ask` where a button is enough,
 * `explain` in Safari, where only the person can do it.
 */
export type Way = "ask" | "explain";

/** Only Safari tells; `false` in the browser, `true` from the home screen. */
const { standalone } = navigator as { standalone?: boolean };
const isSafariOnTouch =
  !isFramed && standalone === false && navigator.maxTouchPoints > 1;

let offer: Offer | null = null;
const listeners = new Set<() => void>();

function keep(made: Offer | null): void {
  offer = made;
  for (const listener of listeners) listener();
}

addEventListener("beforeinstallprompt", (event) => {
  // the browser would ask by itself, over the spools
  event.preventDefault();
  keep(event as Offer);
});
addEventListener("appinstalled", () => {
  keep(null);
});

export const useWay = (): Way | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (offer ? "ask" : isSafariOnTouch ? "explain" : null),
  );

export function install(): void {
  // an offer is good for one question
  void offer?.prompt().catch(() => undefined);
  keep(null);
}

/**
 * From the home screen an iPhone opens on a white page, unless the site had
 * given it a picture as large as the screen when it was added.
 */
export function drawOpening(): void {
  if (!isSafariOnTouch) return;
  const sides = [screen.width, screen.height].map((n) => n * devicePixelRatio);
  const [short, long] = [Math.min(...sides), Math.max(...sides)];
  for (const [orientation, width, height] of [
    ["portrait", short, long],
    ["landscape", long, short],
  ] as const) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = CLOTH;
    ctx.fillRect(0, 0, width, height);
    const link = document.createElement("link");
    link.rel = "apple-touch-startup-image";
    link.media = `(orientation: ${orientation})`;
    link.href = canvas.toDataURL();
    document.head.append(link);
  }
}
