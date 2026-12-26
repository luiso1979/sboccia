import { useEffect, useRef, useState } from "react";
import type { LevelId } from "../generator/garden.ts";
import type { Flower } from "../generator/flower.ts";
import type { Color } from "../rules/types.ts";
import { DYES, INK } from "../theme/palette.ts";
import { isFramed } from "./framed.ts";
import { Icon } from "./Icon.tsx";
import { isApp, publicUrl, shareFromApp } from "./native.ts";
import { to } from "./route.ts";
import { ofDay, shareText, verdict } from "./words.ts";

/** A box inside the stage. */
export interface Slot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where the hoop is. */
export interface Placed {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** The flower is done: the hoop grows, the needle rests beside it. */
export function Bloomed(props: {
  id: LevelId;
  flower: Flower;
  moves: number;
  par: number;
  /** Puts the hoop in the slot; `true` once it has stopped. */
  onPlace: (slot: Slot, isSettled: boolean) => Placed | null;
  onAgain: () => void;
}) {
  const { id, flower, moves, par, onPlace, onAgain } = props;
  const slot = useRef<HTMLDivElement>(null);
  const [hoop, setHoop] = useState<Placed | null>(null);
  const place = useRef(onPlace);
  useEffect(() => {
    place.current = onPlace;
  });
  useEffect(() => {
    const element = slot.current!;
    const send = (isSettled: boolean): void => {
      const parent = element.offsetParent as HTMLElement;
      setHoop(
        place.current(
          {
            x: parent.offsetLeft + element.offsetLeft,
            y: parent.offsetTop + element.offsetTop,
            width: element.offsetWidth,
            height: element.offsetHeight,
          },
          isSettled,
        ),
      );
    };
    const observer = new ResizeObserver(() => {
      send(false);
    });
    observer.observe(element);
    const timer = setTimeout(() => {
      send(true);
    }, 900);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const isDaily = typeof id === "string";
  return (
    <>
      {hoop && <Needle hoop={hoop} color={flower.whorls.at(-1)!.colors[0]!} />}
      <section className="bloomed" aria-live="polite">
        <div ref={slot} className="slot" />
        <h1>{flower.name}</h1>
        <p>{verdict(flower.name, moves, par)}</p>
        {!isDaily ? (
          <a className="button" href={to.level(id + 1)}>
            Prossimo fiore
          </a>
        ) : isFramed ? (
          <a className="button" href={to.collection}>
            Alla raccolta
          </a>
        ) : (
          <ShareButton id={id} name={flower.name} moves={moves} />
        )}
        <nav>
          <button type="button" className="link" onClick={onAgain}>
            Rigioca
          </button>
          {isFramed ? null : isDaily ? (
            <a className="link" href={to.collection}>
              Alla raccolta
            </a>
          ) : (
            <ShareButton id={id} name={flower.name} moves={moves} isSmall />
          )}
        </nav>
      </section>
    </>
  );
}

/** The thread that is left, from the cloth over the rim to the needle. */
function Needle({ hoop, color }: { hoop: Placed; color: Color }) {
  const dye = DYES[color]!;
  // drawn beside a hoop of radius 153
  const size = hoop.radius / 153;
  return (
    <svg
      className="needle"
      viewBox="-150 100 160 120"
      style={{
        left: hoop.x - 150 * size,
        top: hoop.y + 100 * size,
        width: 160 * size,
        height: 120 * size,
      }}
      aria-hidden="true"
    >
      <g fill="none" strokeLinecap="round">
        <path
          d={LEFTOVER}
          transform="translate(.5 2.4)"
          stroke={INK}
          strokeOpacity=".22"
          strokeWidth="2.6"
        />
        <path d={LEFTOVER} stroke={dye.base} strokeWidth="2.6" />
        <path
          d={LEFTOVER}
          stroke={dye.light}
          strokeWidth=".9"
          strokeDasharray="2 2.6"
        />
      </g>
      <g transform="translate(-135 193) rotate(-24)">
        <path d="M-2 3H92" stroke={INK} strokeOpacity=".22" strokeWidth="4" />
        <path
          d="M0-2.7C30-3 70-1.6 96 0 70 1.6 30 3 0 2.7-4.5 2.4-4.5-2.4 0-2.7Z"
          fill="#EDF1F3"
          stroke="#8597A3"
          strokeWidth=".8"
        />
        <path d="M2 0h11" stroke="#6F8290" strokeWidth="1.7" />
        <path d="M18-.9h62" stroke="#fff" />
      </g>
    </svg>
  );
}

const LEFTOVER =
  "M1 122C-5 166-75 184-103 160-131 136-99 114-83 138-69 160-99 184-133 192";

function ShareButton(props: {
  id: LevelId;
  name: string;
  moves: number;
  isSmall?: boolean;
}) {
  const { id, name, moves, isSmall } = props;
  const [isCopied, setCopied] = useState(false);
  const share = async (): Promise<void> => {
    const url = publicUrl(to.level(id));
    const text = shareText(id, name, moves);
    if (isApp) {
      await shareFromApp(text, url);
      return;
    }
    try {
      if (navigator.canShare?.({ text, url })) {
        await navigator.share({ title: "Sboccia", text, url });
        return;
      }
    } catch (error) {
      // they changed their mind, or the page is not allowed to
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  if (isSmall)
    return (
      <button type="button" className="link" onClick={() => void share()}>
        {isCopied ? "Link copiato" : "Manda"}
      </button>
    );
  return (
    <button type="button" className="button" onClick={() => void share()}>
      {isCopied ? "Link copiato" : `Manda il fiore ${ofDay(String(id))}`}
      {!isCopied && <Icon name="share" />}
    </button>
  );
}
