import { useEffect, useRef, useState } from "react";
import type { LevelId } from "../generator/garden.ts";
import type { Level } from "../generator/level.ts";
import { lessonOf, type Lesson } from "../generator/plan.ts";
import { Game, type Notice } from "../game/game.ts";
import type { Layout } from "../game/layout.ts";
import type { Move } from "../rules/types.ts";
import type { Hint } from "../solver/hint.ts";
import { Bloomed } from "./Bloomed.tsx";
import { densityNow } from "./Drawing.tsx";
import { Icon } from "./Icon.tsx";
import { to } from "./route.ts";
import { finish, getSave, keepGame } from "./save.ts";
import { sound } from "./sound.ts";
import { askHint, prepare, prepareAhead } from "./studio.ts";
import { Tag } from "./Tag.tsx";
import { backBy, LESSONS, NOTICES, ofDay, progress } from "./words.ts";

export function Play({ id }: { id: LevelId }) {
  const [level, setLevel] = useState<Level | null>(null);
  const [hasFailed, setFailed] = useState(false);
  useEffect(() => {
    let isHere = true;
    prepare(id).then(
      (made) => {
        if (isHere) setLevel(made);
      },
      () => {
        if (isHere) setFailed(true);
      },
    );
    return () => {
      isHere = false;
    };
  }, [id]);
  if (level) return <Table level={level} />;
  return (
    <main className="waiting">
      <BackLink />
      <p role="status">
        {hasFailed ? "Non riesco a preparare questo fiore." : "Preparo i fili…"}
        {hasFailed && (
          // on the home screen there is nothing else to load the page again
          <button
            type="button"
            className="link"
            onClick={() => {
              location.reload();
            }}
          >
            Riprova
          </button>
        )}
      </p>
    </main>
  );
}

const BackLink = () => (
  <a className="round back" href={to.collection} aria-label="Alla raccolta">
    <Icon name="back" />
  </a>
);

/** Lessons better shown than told: the needle makes the move they teach. */
const SHOWN: Readonly<Partial<Record<Lesson, Move["type"]>>> = {
  release: "release",
  pour: "pour",
  pull: "pull",
  knot: "graft",
};

function Table({ level }: { level: Level }) {
  const { id, flower, par } = level;
  const stage = useRef<HTMLDivElement>(null);
  const game = useRef<Game>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [moves, setMoves] = useState(0);
  const [open, setOpen] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [isThinking, setThinking] = useState(false);
  const [round, setRound] = useState(0);
  const [isOver, setOver] = useState(false);
  const lesson = typeof id === "number" ? lessonOf(id) : null;

  useEffect(() => {
    const root = stage.current!;
    const saved = getSave().game;
    const played = new Game(
      root,
      level,
      round === 0 && saved?.id === id ? saved.moves : [],
      sound,
      {
        onChange: (made, isComplete) => {
          setMoves(made.length);
          setOpen(played.openPetals);
          setHint(null);
          if (isComplete) finish(id, made.length);
          else keepGame(id, made);
        },
        onNotice: setNotice,
        onBloom: () => {
          setOver(true);
        },
      },
    );
    game.current = played;
    setMoves(played.moves.length);
    setOpen(played.openPetals);
    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = root;
      if (!clientWidth || !clientHeight) return;
      played.resize(clientWidth, clientHeight, densityNow());
      setLayout(played.scene.layout);
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      played.destroy();
      game.current = null;
    };
  }, [level, id, round]);

  // the one after is made while this one is played
  useEffect(() => {
    if (typeof id === "number") prepareAhead(id + 1);
  }, [id]);

  const ask = async (wanted?: Move["type"]): Promise<void> => {
    const asked = game.current;
    if (!asked || isThinking) return;
    const made = asked.moves.length;
    setThinking(true);
    try {
      const answer = await askHint(level.board, asked.states, wanted);
      // meanwhile something may have changed
      if (game.current !== asked || asked.moves.length !== made) return;
      setNotice(null);
      if (answer.type === "move") asked.suggest(answer.move);
      else setHint(answer);
    } finally {
      setThinking(false);
    }
  };

  const shown = lesson && moves === 0 && !isOver ? SHOWN[lesson] : undefined;
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => void ask(shown), 1100);
    return () => {
      clearTimeout(timer);
    };
    // once for each time the lesson starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, round]);

  const lines = notice
    ? NOTICES[notice]
    : hint?.type === "back"
      ? "Da qui non trovo la strada."
      : lesson && moves < 2
        ? LESSONS[lesson]
        : typeof id === "string" && moves === 0
          ? `Il fiore ${ofDay(id)}`
          : null;

  return (
    <main className={isOver ? "play is-over" : "play"}>
      <div
        ref={stage}
        className="stage"
        role="img"
        aria-label={`${flower.name}: ${progress(open, flower.petals.length)}`}
      />
      <header className="play-head">
        <BackLink />
        {lines ? (
          <p role="status">
            {lines}
            {!notice && hint?.type === "back" && (
              <button
                type="button"
                className="link"
                onClick={() => game.current?.undo(hint.count)}
              >
                {backBy(hint.count)}
              </button>
            )}
          </p>
        ) : (
          <h1>{flower.name}</h1>
        )}
        {typeof id === "number" && <Tag level={id} />}
      </header>
      {layout && !isOver && (
        <>
          <Undo
            at={layout.undo}
            isIdle={moves === 0}
            isUrged={notice === "stuck"}
            onUndo={() => game.current?.undo()}
          />
          <button
            type="button"
            className={isThinking ? "round is-thinking" : "round"}
            style={place(layout.hint)}
            aria-label="Suggerimento"
            onClick={() => void ask()}
          >
            <Icon name="help" />
          </button>
        </>
      )}
      {isOver && (
        <Bloomed
          id={id}
          flower={flower}
          moves={moves}
          par={par}
          onPlace={(slot, isSettled) =>
            game.current?.scene.present(slot, isSettled) ?? null
          }
          onAgain={() => {
            setOver(false);
            setNotice(null);
            setRound(round + 1);
          }}
        />
      )}
    </main>
  );
}

const place = ({ x, y }: { x: number; y: number }) => ({
  position: "absolute" as const,
  left: x - 22,
  top: y - 22,
});

/** One move back at a touch, all of them if it is held. */
function Undo(props: {
  at: { x: number; y: number };
  isIdle: boolean;
  isUrged: boolean;
  onUndo: () => void;
}) {
  const timer = useRef(0);
  const hasRun = useRef(false);
  const release = (): void => {
    clearInterval(timer.current);
    timer.current = 0;
  };
  useEffect(() => release, []);
  return (
    <button
      type="button"
      className={props.isUrged ? "round is-urged" : "round"}
      style={place(props.at)}
      aria-label="Annulla l’ultima mossa"
      disabled={props.isIdle}
      onPointerDown={() => {
        hasRun.current = false;
        release();
        timer.current = window.setInterval(() => {
          hasRun.current = true;
          props.onUndo();
        }, 420);
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onClick={() => {
        release();
        if (!hasRun.current) props.onUndo();
        hasRun.current = false;
      }}
    >
      <Icon name="undo" />
    </button>
  );
}
