import { PER_CHAPTER } from "../generator/plan.ts";
import { isFramed } from "./framed.ts";
import { Icon } from "./Icon.tsx";
import { update, useSave } from "./save.ts";

/** Safari on the phone, not yet on the home screen. */
const mayForget = (): boolean =>
  !isFramed &&
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  !matchMedia("(display-mode: standalone)").matches;

/**
 * Safari throws away what a site has saved after seven days without a visit,
 * unless the site is on the home screen: worth saying once a chapter is done.
 */
export function Advice() {
  const { advised, done } = useSave();
  if (advised || Object.keys(done).length < PER_CHAPTER || !mayForget())
    return null;
  return (
    <aside className="advice">
      <p>
        Dopo sette giorni senza giocare Safari cancella i fiori fatti. Per
        tenerli, tocca Condividi e poi Aggiungi alla schermata Home.
      </p>
      <button
        type="button"
        className="round"
        aria-label="Ho capito"
        onClick={() => {
          update(() => ({ advised: true }));
        }}
      >
        <Icon name="close" />
      </button>
    </aside>
  );
}
