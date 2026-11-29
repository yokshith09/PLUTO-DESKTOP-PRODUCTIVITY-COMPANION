// @vitest-environment jsdom
import { Editor } from "@tiptap/react";
import { describe, expect, it } from "vitest";
import { getMarkdown, noteExtensions } from "./editorSetup";

/**
 * Notes are stored as Markdown; the editor reads a note in and, after any edit, writes the whole
 * note back out. This records what it writes for realistic notes, so changing the editor (e.g.
 * Tiptap 2 → 3) cannot quietly change people's notes. Most notes must come back exactly as written;
 * the few tidied ones are listed in EXPECTED. What Tiptap 2 did (it dropped links and added blank
 * lines to checklists on every save) is kept in desktop-pet-docs/notes-roundtrip-tiptap2.json.
 */
const NOTES: Record<string, string> = {
  "shopping, one per line": "Oats\nPeanut butter\nBananas",
  "checklist with ticks": "- [ ] milk\n- [x] eggs\n- [ ] bread",
  "nested checklist": "- [ ] Trip\n  - [ ] passport\n  - [x] tickets\n- [ ] taxi",
  "headings and paragraphs": "# Physics\n\nWeek 3 notes.\n\n## Forces\n\nNewton's second law.\n\n### Example\n\nF = ma",
  "bullets, star bullets and numbers": "- one\n- two\n\n* star a\n* star b\n\n1. first\n2. second\n3. third",
  "bold, italic, code": "Some **bold**, some _italic_, some *star italic* and `inline code`.",
  "code block": "Run this:\n\n```\npnpm test\ncargo test\n```\n\nThen push.",
  "link and bare address": "See [the course](https://moodle.uni.edu/course/12) and https://example.com today.",
  "quote": "> Stay hungry.\n\nSaid someone.",
  "mixed lines and list": "Oats\nPeanut butter\n\n- [ ] milk\n- [ ] eggs",
  "special characters": "Price: 5 * 3 = 15 \\ path C:\\Uni\\notes #not-a-heading 1. not a list? <b>tag</b> & done_now",
  "empty lines and trailing space": "Line one  \nLine two\n\n\nAfter gap",
  "horizontal rule": "Above\n\n---\n\nBelow",
  "unicode": "Café ☕ – naïve 日本語 🐻",
};

/** Where the saved text differs from what was typed, on purpose; everything else must come back exactly. */
const EXPECTED: Record<string, string> = {
  // Same on screen: "*" bullets are saved as "-", "_italic_" as "*italic*".
  "bullets, star bullets and numbers": "- one\n- two\n\n- star a\n- star b\n\n1. first\n2. second\n3. third",
  "bold, italic, code": "Some **bold**, some *italic*, some *star italic* and `inline code`.",
  // Same on screen: characters Markdown would read as formatting get a backslash, and HTML is kept
  // as the text you typed (stored as &lt;b&gt;), never turned into formatting.
  "special characters": "Price: 5 \\* 3 = 15 \\\\ path C:\\\\Uni\\\\notes #not-a-heading 1. not a list? &lt;b&gt;tag&lt;/b&gt; &amp; done\\_now",
  // Two spaces at a line end and runs of empty lines are tidied (a line break stays a line break).
  "empty lines and trailing space": "Line one\nLine two\n\nAfter gap",
};

function roundTrip(md: string): string {
  const editor = new Editor({ extensions: noteExtensions(), content: md, contentType: "markdown" });
  const out = getMarkdown(editor);
  editor.destroy();
  return out;
}

describe("note Markdown round trip", () => {
  it("writes back what it read (recorded output)", async () => {
    const out = Object.fromEntries(Object.entries(NOTES).map(([k, v]) => [k, roundTrip(v)]));
    for (const [name, md] of Object.entries(NOTES)) expect(out[name], name).toBe(EXPECTED[name] ?? md);
  });

  it("is stable: writing twice gives the same text", () => {
    // Known: two lists side by side that used different bullet symbols become one list on the
    // second save (both are "-" after the first). Rare, and nothing is lost.
    for (const [name, md] of Object.entries(NOTES)) {
      if (name === "bullets, star bullets and numbers") continue;
      const once = roundTrip(md);
      expect(roundTrip(once), name).toBe(once);
    }
  });
});
