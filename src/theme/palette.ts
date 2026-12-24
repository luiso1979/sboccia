/** Ricamo: threads on linen. */
export interface Dye {
  readonly base: string;
  readonly dark: string;
  readonly light: string;
}

export const CLOTH = "#B7C5CD";
/** The cloth stretched on the hoop catches a little more light. */
export const STRETCHED = "#C2CED5";
export const INK = "#22374F";
export const LINEN = "#F6F1E4";
export const WOOD = {
  light: "#F0DFC4",
  base: "#DEC7A6",
  groove: "#CDB28B",
  dark: "#C3A67E",
  line: "#A5855C",
};
export const BRASS = { base: "#C9A24E", dark: "#94722B" };

/**
 * By `Color`: saffron, ink, madder, ivory, sage, violet. They stay apart for
 * color-blind eyes too: check a new one before adding it.
 */
export const DYES: readonly Dye[] = [
  { base: "#DE9E2C", dark: "#A96F10", light: "#F7CE78" },
  { base: "#23384F", dark: "#101F30", light: "#5F7B99" },
  { base: "#B23F2D", dark: "#7D2417", light: "#DE7A64" },
  { base: "#F3EDDD", dark: "#BFB496", light: "#FFFFFF" },
  { base: "#5F8F7C", dark: "#3A6655", light: "#9BC4B2" },
  { base: "#6F5190", dark: "#46305F", light: "#A78DC1" },
];

/** Place of ivory among the dyes: the only one paler than the cloth. */
export const IVORY = 3;

export const withAlpha = (hex: string, alpha: number): string =>
  hex +
  Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0");
