import { Sound } from "../game/sound.ts";
import { getSave } from "./save.ts";

/** One for the whole app: browsers allow few audio contexts. */
export const sound = new Sound(getSave().sound);
