import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  chapterName,
  chapterOf,
  firstLevelOf,
  flowersOf,
} from "../generator/garden.ts";
import type { Flower } from "../generator/flower.ts";
import { levelFrom } from "../generator/level.ts";
import { PER_CHAPTER } from "../generator/plan.ts";
import { Session } from "../game/session.ts";
import type { State } from "../rules/types.ts";
import { drawFlower, LivingFlower } from "../theme/bloom.ts";
import { CORD, drawCord, drawHoop, RIM } from "../theme/embroidery.ts";
import { Track } from "../theme/shapes.ts";
import { Advice } from "./Advice.tsx";
import { Drawing, type Draw } from "./Drawing.tsx";
import { Frieze } from "./Frieze.tsx";
import { Icon } from "./Icon.tsx";
import { to, today } from "./route.ts";
import { findOf, nextLevel, update, useSave, type Save } from "./save.ts";
import { sound } from "./sound.ts";
import { prepareAhead } from "./studio.ts";
import { Tag } from "./Tag.tsx";
import { doneOf } from "./words.ts";

/** A chapter of the garden: twelve flowers, done or still to be. */
export function Collection({ chapter }: { chapter: number | null }) {
  const save = useSave();
  const next = nextLevel(save);
  const reached = Math.max(chapterOf(next), ...played(save).map(chapterOf));
  const shown = Math.min(chapter ?? chapterOf(next), reached);
  const flowers = useMemo(() => flowersOf(shown), [shown]);
  const first = firstLevelOf(shown);
  const done = flowers.filter((_, i) => first + i in save.done).length;

  // the next flower is made while one looks at the others
  useEffect(() => {
    prepareAhead(next);
  }, [next]);

  const swipe = useSwipe({
    left: shown < reached ? to.chapter(shown + 1) : null,
    right: shown > 0 ? to.chapter(shown - 1) : null,
  });

  return (
    <main className="collection" {...swipe}>
      <header className="collection-head">
        <ChapterLink
          to={shown > 0 ? to.chapter(shown - 1) : null}
          label="Capitolo precedente"
          icon="back"
        />
        <div>
          <h1>{chapterName(shown)}</h1>
          <p>{doneOf(done, PER_CHAPTER)}</p>
        </div>
        <ChapterLink
          to={shown < reached ? to.chapter(shown + 1) : null}
          label="Capitolo successivo"
          icon="forward"
        />
      </header>
      <Frieze />
      <ol className="flowers" key={shown}>
        {flowers.map((flower, i) => (
          <li key={i}>
            <Plot
              flower={flower}
              level={first + i}
              isNext={first + i === next}
              isDone={first + i in save.done}
            />
          </li>
        ))}
      </ol>
      <Frieze />
      <footer className="collection-foot">
        <Advice />
        <a className="button" href={to.level(next)}>
          {next === 1 && !save.game ? "Comincia" : "Continua"}
        </a>
        <nav>
          <button
            type="button"
            className="round"
            aria-label={save.sound ? "Togli i suoni" : "Rimetti i suoni"}
            onClick={() => {
              const enabled = !save.sound;
              sound.enabled = enabled;
              update(() => ({ sound: enabled }));
              sound.wake();
              if (enabled) sound.tie();
            }}
          >
            <Icon name={save.sound ? "sound" : "silence"} />
          </button>
          <a className="link" href={to.today}>
            {today() in save.days
              ? "Il fiore di oggi è fatto"
              : "Fiore del giorno"}
          </a>
          <a className="round" href={to.guide} aria-label="Come si gioca">
            <Icon name="help" />
          </a>
        </nav>
      </footer>
    </main>
  );
}

/** Levels done out of order, by following a link, open their chapter too. */
const played = ({ done }: Save): number[] => Object.keys(done).map(Number);

function ChapterLink(props: {
  to: string | null;
  label: string;
  icon: "back" | "forward";
}) {
  return props.to ? (
    <a className="round" href={props.to} aria-label={props.label}>
      <Icon name={props.icon} />
    </a>
  ) : (
    <span className="round" />
  );
}

function Plot(props: {
  flower: Flower;
  level: number;
  isNext: boolean;
  isDone: boolean;
}) {
  const { flower, level, isNext, isDone } = props;
  const drawFlat = useCallback<Draw>(
    (ctx, { width, height }) => {
      ctx.translate(width / 2, height / 2);
      drawFlower(ctx, flower, width * 0.485, isDone ? "bloom" : "pencil");
    },
    [flower, isDone],
  );
  if (isNext) return <OnTheHoop flower={flower} level={level} />;
  return isDone ? (
    <a href={to.level(level)} aria-label={`${flower.name}, fiore ${level}`}>
      <Drawing draw={drawFlat} />
      <Tag level={level} />
    </a>
  ) : (
    <>
      <Drawing draw={drawFlat} />
      <Tag level={level} />
    </>
  );
}

/** The flower being made, as it was left. */
function OnTheHoop({ flower, level }: { flower: Flower; level: number }) {
  const save = useSave();
  const { game } = save;
  const find = findOf(save, level);
  const board = useMemo(
    () => (find ? (levelFrom(level, find)?.board ?? null) : null),
    [find, level],
  );
  const state = useMemo<State | null>(
    () =>
      board && game?.id === level ? new Session(board, game.moves).state : null,
    [board, game, level],
  );
  const seats = board?.hoopSeats ?? 16;
  const draw = useCallback<Draw>(
    (ctx, { width, height }, density) => {
      // with some cloth around, for the screw and the shadow
      const scale = width / ((116 + RIM) * 2 + 40);
      const radius = 116 * scale;
      ctx.translate(width / 2, height / 2);
      drawHoop(ctx, radius, seats, scale, density);
      const open = state?.open ?? flower.petals.map(() => false);
      new LivingFlower(flower, radius * 0.845, density, open).draw(
        ctx,
        new Map(),
      );
      let seat = 0;
      const step = (Math.PI * 2) / seats;
      const cap = ((CORD / 2 + 2.2) * scale) / radius;
      for (const { color, length } of state?.hoop ?? []) {
        const from = -Math.PI / 2 - seat * step - cap;
        const end = -Math.PI / 2 - (seat + length) * step + cap;
        const track = Track.around(radius, from, Math.min(from, end));
        drawCord(ctx, track, 0, track.length, {
          color,
          width: CORD * scale,
          shadow: 0.5,
        });
        seat += length;
      }
    },
    [flower, seats, state],
  );
  return (
    <a
      className="on-the-hoop"
      href={to.level(level)}
      aria-label={`${flower.name}, fiore ${level}, da ${state ? "finire" : "cominciare"}`}
    >
      <Drawing draw={draw} />
      <Tag level={level} />
    </a>
  );
}

/** From a chapter to the next with a sweep of the thumb. */
function useSwipe(links: { left: string | null; right: string | null }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: ({ touches }: React.TouchEvent) => {
      const touch = touches[0]!;
      start.current =
        touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd: ({ changedTouches }: React.TouchEvent) => {
      if (!start.current) return;
      const touch = changedTouches[0]!;
      const dx = touch.clientX - start.current.x;
      const dy = touch.clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const link = dx < 0 ? links.left : links.right;
      if (link) location.hash = link;
    },
  };
}
