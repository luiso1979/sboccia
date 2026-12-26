import { isFramed } from "./framed.ts";
import { isApp } from "./native.ts";

/**
 * The service worker keeps the whole game on the phone. A new version waits
 * until nobody is embroidering, because it starts the page again and throws
 * away files that the old one may still ask for. The app is renewed by the
 * store instead.
 */
let registration: ServiceWorkerRegistration | null = null;
let isIdle = false;
let timer = 0;

/**
 * The page settles first: a font asked for in the same moment keeps the old
 * version at work, and the new one can stay at the door for minutes.
 */
const CALM = 1500;

function renewIfIdle(): void {
  clearTimeout(timer);
  // with no controller this is the first visit: there is nothing to renew
  if (!isIdle || !registration?.waiting || !navigator.serviceWorker.controller)
    return;
  timer = window.setTimeout(() => {
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  }, CALM);
}

/** Whether the page can start again without anybody minding. */
export function setIdle(isNow: boolean): void {
  isIdle = isNow;
  renewIfIdle();
}

async function keepUp(): Promise<void> {
  const { serviceWorker } = navigator;
  const made = await serviceWorker.register("sw.js");
  registration = made;
  // it may be arriving already, or have arrived the last time
  const follow = (): void =>
    made.installing?.addEventListener("statechange", renewIfIdle);
  follow();
  made.addEventListener("updatefound", follow);
  renewIfIdle();
  // also when it is another tab that has let the new version in
  serviceWorker.addEventListener("controllerchange", () => {
    location.reload();
  });
  // from the home screen the same page may stay open for weeks
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible")
      made.update().catch(() => undefined);
  });
}

if (import.meta.env.PROD && !isApp && !isFramed && "serviceWorker" in navigator)
  addEventListener("load", () => {
    // without it the game works all the same, as long as there is a network
    keepUp().catch(() => undefined);
  });
