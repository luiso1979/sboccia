import { Icon } from "./Icon.tsx";
import { install, useWay, type Way } from "./install.ts";
import { update, useSave } from "./save.ts";

/** Flowers done before saying that the game can stay on the phone. */
const SOON = 3;

/** How to have the game among the other apps, in the ways of each browser. */
export const Installing = ({ way }: { way: Way }) =>
  way === "ask" ? (
    <p>
      Sboccia si può installare: si apre come un’app e si gioca anche senza
      rete.{" "}
      <button type="button" className="link" onClick={install}>
        Installa
      </button>
    </p>
  ) : (
    <p>
      Per giocare anche senza rete e non perdere i fiori fatti, tocca Condividi
      e poi Aggiungi alla schermata Home.
    </p>
  );

/** Said once in the collection; it stays in the guide. */
export function Advice() {
  const { advised, done } = useSave();
  const way = useWay();
  if (!way || advised || Object.keys(done).length < SOON) return null;
  return (
    <aside className="advice">
      <Installing way={way} />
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
