import { describe, expect, it } from "vitest";
import { pack, unpack } from "../src/app/carried.ts";

describe("flowers in the cookie", () => {
  it("come back as they were", () => {
    const garden = {
      done: { 1: 2, 2: 3, 3: 4, 31: 16, 32: 120, 5000: 21 },
      days: { "2026-12-24": 14, "2026-12-25": 13, "2027-01-01": 40 },
    };
    expect(unpack(pack(garden))).toEqual(garden);
  });

  it("are written with characters a cookie takes", () => {
    const garden = { done: { 1: 2, 2: 40, 9: 36 }, days: { "2027-01-31": 9 } };
    expect(pack(garden)).toMatch(/^[\w.*-]+$/);
  });

  it("fit in one, after months of playing", () => {
    const done = Object.fromEntries(
      Array.from({ length: 1000 }, (_, i) => [i + 1, 20 + (i % 30)]),
    );
    expect(pack({ done, days: {} }).length).toBeLessThan(3900);
  });

  it("may be none", () => {
    const none = { done: {}, days: {} };
    expect(unpack(pack(none))).toEqual(none);
  });

  it("are left out when they cannot be read", () => {
    expect(unpack("x")).toEqual({ done: {}, days: {} });
    expect(unpack("1-2.?.4*zz")).toEqual({ done: { 1: 2, 3: 4 }, days: {} });
  });
});
