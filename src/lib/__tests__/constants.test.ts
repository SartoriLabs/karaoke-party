import { describe, expect, it } from "vitest";
import { SCORE_SCREEN_MS } from "../constants";

describe("constants", () => {
  it("keeps the score screen up for 7 seconds", () => {
    expect(SCORE_SCREEN_MS).toBe(7000);
  });
});
