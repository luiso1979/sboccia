import type { Save } from "./save.ts";

/**
 * On the home screen of an iPhone the game gets an empty drawer of its own,
 * where Safari copies only the cookies: the flowers done travel in one.
 */
const NAME = "sboccia";
/** Browsers drop a cookie longer than 4096 characters. */
const ROOM = 3900;

type Garden = Pick<Save, "done" | "days">;

/** `1-2.3.4_v-g`: 1, 2 and 3 done in 2, 3 and 4 moves, 31 in 16. */
function write(entries: readonly (readonly [number, number])[]): string {
  let text = "";
  let last = NaN;
  for (const [key, moves] of [...entries].sort(([a], [b]) => a - b)) {
    if (key === last + 1) text += ".";
    else text += `${text && "_"}${key.toString(36)}-`;
    text += moves.toString(36);
    last = key;
  }
  return text;
}

function read(text: string): [number, number][] {
  return text.split("_").flatMap((run) => {
    const [first = "", moves = ""] = run.split("-");
    const from = parseInt(first, 36);
    return moves
      .split(".")
      .map((count, i): [number, number] => [from + i, parseInt(count, 36)])
      .filter(([key, count]) => key > 0 && count > 0);
  });
}

export function pack({ done, days }: Garden): string {
  const levels = Object.entries(done).map(
    ([level, moves]) => [Number(level), moves] as const,
  );
  const dates = Object.entries(days).map(
    ([day, moves]) => [Number(day.replaceAll("-", "")), moves] as const,
  );
  return `${write(levels)}*${write(dates)}`;
}

export function unpack(text: string): Garden {
  const [levels = "", dates = ""] = text.split("*");
  return {
    done: Object.fromEntries(read(levels)),
    days: Object.fromEntries(
      read(dates).map(([date, moves]) => [
        String(date).replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"),
        moves,
      ]),
    ),
  };
}

/** Puts the flowers in the cookie, where there is a home screen to go to. */
export function carry(garden: Garden): void {
  if ((navigator as { standalone?: boolean }).standalone !== false) return;
  const text = pack(garden);
  if (text.length > ROOM) return;
  const folder = new URL(".", location.href).pathname;
  try {
    document.cookie = `${NAME}=${text}; max-age=31536000; path=${folder}; samesite=strict`;
  } catch {
    // no cookies here: the home screen will start from the first flower
  }
}

/** What came along in the cookie, if anything did. */
export function carried(): Garden | null {
  try {
    const found = new RegExp(`(?:^|; )${NAME}=([^;]+)`).exec(document.cookie);
    return found && unpack(found[1]!);
  } catch {
    return null;
  }
}
