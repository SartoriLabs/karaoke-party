import { describe, expect, it } from "vitest";
import { playerErrorMessage, playerErrorTip, unplayableReason, type VideoItem } from "../playability";

const ok: VideoItem = {
  id: "kcCh1yBChUQ",
  snippet: { liveBroadcastContent: "none" },
  status: { embeddable: true, privacyStatus: "public", uploadStatus: "processed" },
  contentDetails: { contentRating: {} },
};

describe("unplayableReason", () => {
  it("accepts a normal embeddable video", () => {
    expect(unplayableReason(ok)).toBeNull();
  });
  it("rejects non-embeddable, private and unprocessed videos", () => {
    expect(unplayableReason({ ...ok, status: { ...ok.status, embeddable: false } })).toMatch(/incorporado/);
    expect(unplayableReason({ ...ok, status: { ...ok.status, privacyStatus: "private" } })).toMatch(/privado/);
    expect(unplayableReason({ ...ok, status: { ...ok.status, uploadStatus: "uploaded" } })).toMatch(/indisponível/);
  });
  it("rejects age-restricted videos", () => {
    expect(unplayableReason({ ...ok, contentDetails: { contentRating: { ytRating: "ytAgeRestricted" } } })).toMatch(/idade/);
  });
  it("rejects live streams", () => {
    expect(unplayableReason({ ...ok, snippet: { liveBroadcastContent: "live" } })).toMatch(/ao vivo/);
  });
  it("checks region restrictions for Brazil", () => {
    expect(unplayableReason({ ...ok, contentDetails: { regionRestriction: { blocked: ["BR"] } } })).toMatch(/Brasil/);
    expect(unplayableReason({ ...ok, contentDetails: { regionRestriction: { allowed: ["US"] } } })).toMatch(/Brasil/);
    expect(unplayableReason({ ...ok, contentDetails: { regionRestriction: { allowed: ["US", "BR"] } } })).toBeNull();
    expect(unplayableReason({ ...ok, contentDetails: { regionRestriction: { blocked: ["DE"] } } })).toBeNull();
  });
});

describe("playerErrorMessage", () => {
  it("explains the common player errors", () => {
    expect(playerErrorMessage(150)).toMatch(/login/);
    expect(playerErrorMessage(101)).toMatch(/login/);
    expect(playerErrorMessage(100)).toMatch(/removido/);
    expect(playerErrorMessage(999)).toMatch(/não conseguiu/);
  });
});

describe("playerErrorTip", () => {
  it("tells how to unblock YouTube cookies on sign-in / bot-check errors", () => {
    for (const code of [101, 150]) {
      const tip = playerErrorTip(code);
      expect(tip).toMatch(/Brave/);
      expect(tip).toMatch(/Shields/);
      expect(tip).toMatch(/cookies de terceiros para youtube\.com/);
    }
  });
  it("shows no tip for other errors", () => {
    for (const code of [2, 5, 100, 152, 153, 999]) expect(playerErrorTip(code)).toBeNull();
  });
});
