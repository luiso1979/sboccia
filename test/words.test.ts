import { describe, expect, it } from "vitest";
import {
  doneOf,
  isFeminine,
  ofDay,
  shareText,
  verdict,
} from "../src/app/words.ts";

describe("words", () => {
  it("agree with the name of the flower", () => {
    expect(isFeminine("Cosmea")).toBe(true);
    expect(isFeminine("Clematide Rodi")).toBe(true);
    expect(isFeminine("Rosa canina")).toBe(true);
    expect(isFeminine("Aglio rosa")).toBe(false);
    expect(isFeminine("Giglio Trina")).toBe(false);
  });

  it("say how it went", () => {
    expect(verdict("Cosmea", 22, 15)).toBe(
      "Fiorita in 22 mosse. Si può fare in 15.",
    );
    expect(verdict("Croco", 7, 7)).toBe(
      "Fiorito in 7 mosse, il minimo che conosco.",
    );
    expect(verdict("Croco", 6, 7)).toBe(
      "Fiorito in 6 mosse. Io ne avevo trovate 7.",
    );
  });

  it("count one and many", () => {
    expect(doneOf(1, 12)).toBe("1 fiore su 12");
    expect(doneOf(7, 12)).toBe("7 fiori su 12");
  });

  it("name the days", () => {
    expect(ofDay("2026-12-24")).toBe("del 24 dicembre");
    expect(ofDay("2026-12-08")).toBe("dell’8 dicembre");
    expect(ofDay("2027-01-11")).toBe("dell’11 gennaio");
    expect(ofDay("2027-02-01")).toBe("del 1º febbraio");
    expect(shareText("2026-12-24", "Dalia", 17)).toBe(
      "Dalia, il fiore del 24 dicembre: a me è riuscito in 17 mosse.",
    );
  });
});
