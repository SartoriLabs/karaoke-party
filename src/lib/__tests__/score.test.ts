import { describe, expect, it } from "vitest";
import { PHRASES, formatScore, phraseGroup, pickPhrase, scoreOf } from "../score";
import { rankLabel } from "../ranking";
import { joinNames } from "../names";

describe("score", () => {
  it("shows 10 when nobody voted", () => {
    expect(scoreOf(0, 0)).toBe(10);
  });

  it("averages votes with one decimal", () => {
    expect(formatScore(scoreOf(26, 3))).toBe("8.7");
    expect(formatScore(scoreOf(9 + 8, 2))).toBe("8.5");
    expect(formatScore(10)).toBe("10.0");
  });

  it("groups phrases by the integer part of the shown score", () => {
    expect(phraseGroup(1)).toBe("low");
    expect(phraseGroup(6.9)).toBe("low");
    expect(phraseGroup(7)).toBe(7);
    expect(phraseGroup(8.6)).toBe(8);
    expect(phraseGroup(9.96)).toBe(10); // displayed as 10.0
    expect(phraseGroup(10)).toBe(10);
  });

  it("picks a phrase from the right group", () => {
    expect(PHRASES[9]).toContain(pickPhrase(9.2, () => 0.5));
    expect(PHRASES.low).toContain(pickPhrase(3, () => 0.999));
    expect(PHRASES[10]).toContain(pickPhrase(10, () => 0));
  });
});

describe("ranking labels", () => {
  it("uses medals for the top 3, then positions", () => {
    expect([0, 1, 2, 3, 9].map(rankLabel)).toEqual(["🥇", "🥈", "🥉", "4º", "10º"]);
  });
});

describe("joinNames", () => {
  it("joins in Portuguese", () => {
    expect(joinNames(["Ana"])).toBe("Ana");
    expect(joinNames(["Ana", "Bia"])).toBe("Ana e Bia");
    expect(joinNames(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
  });
});
