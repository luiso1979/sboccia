import { version } from "../../package.json";
import { flowersOf } from "../generator/garden.ts";
import type { Color } from "../rules/types.ts";
import { LivingFlower } from "../theme/bloom.ts";
import {
  CORD,
  CORNER,
  drawButton,
  drawCord,
  drawEyelet,
  drawFray,
  drawSpool,
  type Layer,
} from "../theme/embroidery.ts";
import { Track, type Point } from "../theme/shapes.ts";
import { Installing } from "./Advice.tsx";
import { Drawing, type Draw } from "./Drawing.tsx";
import { Icon } from "./Icon.tsx";
import { useWay } from "./install.ts";
import { to } from "./route.ts";
import { nextLevel, useSave } from "./save.ts";

const [SAFFRON, INK, MADDER, IVORY, SAGE] = [0, 1, 2, 3, 4] as const;

const spool =
  (...layers: Layer[]): Draw =>
  (ctx, { width, height }) => {
    ctx.translate(width / 2, height * 0.88);
    drawSpool(ctx, layers, 12, height / 92);
  };

/** A thread through the middle of the picture, in cells around the center. */
const thread =
  (
    cells: readonly Point[],
    color: Color,
    more?: { unveiled?: number; frayed?: boolean; button?: Color },
  ): Draw =>
  (ctx, { width, height }) => {
    const scale = height / 92;
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    const track = Track.through(
      cells.map(({ x, y }) => ({ x: x * 38, y: y * 38 })),
      CORNER * 0.8,
    );
    const unveiled = more?.unveiled ?? 1;
    if (more?.frayed) {
      const { tx, ty, ...at } = track.at(0);
      drawFray(ctx, at, Math.atan2(-ty, -tx), color, CORD, unveiled);
    }
    drawCord(ctx, track, 0, track.length, { color, width: CORD, unveiled });
    if (more?.button !== undefined)
      drawButton(ctx, track.at(track.length / 2), more.button, 1);
  };

const flower: Draw = (ctx, { width, height }, density) => {
  const [, , , fourth] = flowersOf(0);
  ctx.translate(width / 2, height / 2);
  const open = fourth!.petals.map(({ whorl, id }) => whorl < 1 || id < 6);
  new LivingFlower(fourth!, height * 0.48, density, open).draw(ctx, new Map());
};

const BEND: readonly Point[] = [
  { x: -0.8, y: 0.8 },
  { x: -0.8, y: 0 },
  { x: 0, y: 0 },
  { x: 0.8, y: 0 },
];
const STRAIGHT: readonly Point[] = [
  { x: -0.9, y: 0 },
  { x: 0, y: 0 },
  { x: 0.9, y: 0 },
];

/** What each thing does, and the level where it is first met. */
const ITEMS: readonly {
  readonly from: number;
  readonly draw: Draw;
  readonly title: string;
  readonly text: string;
}[] = [
  {
    from: 1,
    draw: spool({ color: MADDER, turns: 7 }),
    title: "Il rocchetto",
    text: "Quando è di un colore solo, toccalo: il filo sale sul telaio e riempie i petali del suo colore. Quello che avanza resta sul telaio e occupa posto.",
  },
  {
    from: 1,
    draw: flower,
    title: "Il fiore",
    text: "Si riempie dal cuore verso fuori. Un petalo è pronto, con il bordo intero, quando sono pieni quelli su cui poggia.",
  },
  {
    from: 13,
    draw: spool({ color: SAFFRON, turns: 4 }, { color: INK, turns: 5 }),
    title: "Il rocchetto misto",
    text: "Il filo in cima si trascina su un altro rocchetto, se ci sta. Due fili dello stesso colore uno sull’altro diventano uno.",
  },
  {
    from: 25,
    draw: thread(BEND, SAGE),
    title: "Il filo sul tavolo",
    text: "Trascinalo per un capo fino a un’asola e si avvolge sul rocchetto lì sopra. Non passa sugli altri fili, ma lo puoi lasciare dove vuoi.",
  },
  {
    from: 37,
    draw: thread(STRAIGHT, SAFFRON, { frayed: true }),
    title: "Il capo sfilacciato",
    text: "Non passa dall’asola: tira l’altro capo. Se sono sfilacciati tutti e due, portalo sul capo di un filo dello stesso colore e si legano.",
  },
  {
    from: 49,
    draw: (ctx, { width, height }) => {
      ctx.translate(width / 2, height / 2);
      drawEyelet(ctx, MADDER, (height / 92) * 1.8);
    },
    title: "L’asola colorata",
    text: "Lascia passare solo i fili del suo colore.",
  },
  {
    from: 53,
    draw: thread(STRAIGHT, IVORY, { button: INK }),
    title: "Il bottone",
    text: "Tiene fermo un filo finché tutti i petali del colore del bottone non sono pieni.",
  },
  {
    from: 57,
    draw: thread(BEND, INK, { unveiled: 0 }),
    title: "Il filo velato",
    text: "Mostra il suo colore quando ha la strada libera per uscire.",
  },
];

export function Guide() {
  const next = nextLevel(useSave());
  const way = useWay();
  const met = ITEMS.filter(({ from }) => from <= next);
  return (
    <main className="guide">
      <a className="round back" href={to.collection} aria-label="Alla raccolta">
        <Icon name="back" />
      </a>
      <h1>Come si gioca</h1>
      <p>
        Porta tutti i fili sul fiore. Un tratto di filo vale un giro sul
        rocchetto, un posto sul telaio e un petalo.
      </p>
      <ul>
        {met.map(({ draw, title, text }) => (
          <li key={title}>
            <Drawing draw={draw} />
            <div>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p>
        Non c’è tempo e non ci sono vite. L’annulla torna indietro quanto vuoi:
        tienilo premuto per tornare all’inizio. Il punto di domanda mostra una
        mossa buona.
      </p>
      {met.length < ITEMS.length && <p>Il resto lo trovi andando avanti.</p>}
      {way && <Installing way={way} />}
      <p className="version">Versione {version}</p>
    </main>
  );
}
