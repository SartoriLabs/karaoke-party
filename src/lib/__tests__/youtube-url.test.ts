import { describe, expect, it } from "vitest";
import { looksLikeUrl, parseYouTubeId } from "../youtube-url";

describe("parseYouTubeId", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=abc", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://music.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=xyz", "dQw4w9WgXcQ"],
    ["youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/live/dQw4w9WgXcQ?feature=share", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/watch?v=7eEWoltlF4E&list=RD7eEWoltlF4E&start_radio=1", "7eEWoltlF4E"],
    ["https://www.youtube.com/watch?list=RDfrpfRwGv6KU&v=frpfRwGv6KU&index=2&t=30s", "frpfRwGv6KU"],
    ["https://youtu.be/frpfRwGv6KU?list=RDfrpfRwGv6KU&start_radio=1", "frpfRwGv6KU"],
  ])("parses %s", (url, id) => {
    expect(parseYouTubeId(url)).toBe(id);
  });

  it.each([
    "",
    "evidências chitãozinho",
    "https://vimeo.com/123456",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/channel/UC123",
    "https://evil.com/watch?v=dQw4w9WgXcQ",
  ])("rejects %s", (text) => {
    expect(parseYouTubeId(text)).toBeNull();
  });
});

describe("looksLikeUrl", () => {
  it("detects pasted links", () => {
    expect(looksLikeUrl("https://youtu.be/x")).toBe(true);
    expect(looksLikeUrl("www.youtube.com/watch?v=x")).toBe(true);
    expect(looksLikeUrl("evidencias")).toBe(false);
  });
});
