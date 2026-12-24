import type { LevelId } from "../generator/garden.ts";
import type { Lesson } from "../generator/plan.ts";
import type { Notice } from "../game/game.ts";

/** Shown over the hoop when something new comes up: two short lines at most. */
export const LESSONS: Readonly<Record<Lesson, string>> = {
  release: "Tocca un rocchetto: il suo filo riempie i petali.",
  order: "Il telaio ha pochi posti: comincia dal cuore del fiore.",
  pour: "Trascina il filo in cima su un altro rocchetto.",
  pull: "Trascina un capo del filo fino a un’asola.",
  frayed: "Un capo sfilacciato non passa dall’asola: tira l’altro.",
  knot: "Sfilacciato da tutti e due i capi: legalo a un filo uguale.",
  eyelet: "Dall’asola colorata passano solo i fili del suo colore.",
  button: "Il bottone salta quando il suo colore è tutto fiorito.",
  veil: "Il filo velato mostra il colore quando può uscire.",
};

export const NOTICES: Readonly<Record<Notice, string>> = {
  held: "Il bottone lo tiene finché il suo colore non è fiorito.",
  frayed: "Questo capo è sfilacciato: non passa dall’asola.",
  "tie-first": "Sfilacciato da tutti e due i capi: legalo a un filo uguale.",
  "eyelet-color": "Da quest’asola passano solo fili del suo colore.",
  "spool-full": "Su quel rocchetto non ci sta.",
  mixed: "Il rocchetto parte solo quando è di un colore.",
  empty: "Questo rocchetto è vuoto.",
  "hoop-full": "Sul telaio non c’è posto per tutto il filo.",
  "same-spool": "È già su questo rocchetto.",
  "other-color": "Si legano solo fili dello stesso colore.",
  "too-long": "Insieme sarebbero troppo lunghi per un rocchetto.",
  blocked: "Non ha ancora una strada libera.",
  stuck: "Non entra più niente: torna indietro di qualche mossa.",
};

/** Names in -a are feminine, and so are these. */
const FEMININE = new Set([
  "Adonide",
  "Amarillide",
  "Borragine",
  "Clematide",
  "Coreopside",
  "Driade",
  "Emerocallide",
  "Miosotide",
  "Nerine",
  "Plumbago",
  "Trientale",
]);

export const isFeminine = (name: string): boolean => {
  const flower = name.split(" ")[0]!;
  return flower.endsWith("a") || FEMININE.has(flower);
};

const count = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`;

export function verdict(name: string, moves: number, par: number): string {
  const done = `${isFeminine(name) ? "Fiorita" : "Fiorito"} in ${count(moves, "mossa", "mosse")}`;
  if (moves > par) return `${done}. Si può fare in ${par}.`;
  if (moves === par) return `${done}, il minimo che conosco.`;
  return `${done}. Io ne avevo trovate ${par}.`;
}

export const backBy = (moves: number): string =>
  `Torna indietro di ${count(moves, "mossa", "mosse")}`;

export const progress = (open: number, all: number): string =>
  `${count(open, "petalo", "petali")} su ${all}`;

export const doneOf = (done: number, all: number): string =>
  `${count(done, "fiore", "fiori")} su ${all}`;

const MONTH = new Intl.DateTimeFormat("it", { month: "long" });

/** "del 24 dicembre", "dell’8 dicembre", "del 1º dicembre". */
export function ofDay(day: string): string {
  const date = new Date(`${day}T12:00`);
  const number = date.getDate();
  const month = MONTH.format(date);
  if (number === 1) return `del 1º ${month}`;
  return `${number === 8 || number === 11 ? "dell’" : "del "}${number} ${month}`;
}

export const shareText = (id: LevelId, name: string, moves: number): string =>
  typeof id === "string"
    ? `${name}, il fiore ${ofDay(id)}: a me è riuscito in ${count(moves, "mossa", "mosse")}.`
    : `${name}, fiore numero ${id}: a me è riuscito in ${count(moves, "mossa", "mosse")}.`;
