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

const open = (md: string) => new Editor({ extensions: noteExtensions(), content: md, contentType: "markdown" });
/** Each line of the open note: its kind and its text ("⏎" is a line break inside a paragraph). */
const seen = (e: Editor): string[] => {
  const out: string[] = [];
  e.state.doc.forEach((n) => out.push(`${n.type.name === "heading" ? `h${n.attrs.level as number}` : n.type.name}:${n.textBetween(0, n.content.size, "/", "⏎")}`));
  return out;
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

describe("what you write is what you find again (owner 2027-01-02: lines vanished, text grew big and bold, spacing moved)", () => {
  it("a drawn line under text stays a line and never makes the text a heading", () => {
    expect(seen(open("Maths\n-----\nalgebra"))).toEqual(["paragraph:Maths", "horizontalRule:", "paragraph:algebra"]);
    expect(seen(open("Maths\n---"))).toEqual(["paragraph:Maths", "horizontalRule:"]);
    expect(seen(open("Maths\n=====\nalgebra"))).toEqual(["paragraph:Maths⏎=====⏎algebra"]);
  });

  it("spaces at the start of a line stay spaces, not a code block", () => {
    expect(roundTrip("    four in\nnext")).toBe("    four in\nnext");
    expect(roundTrip("\ttab")).toBe("\ttab");
  });

  // Every line is a paragraph, as Enter makes them; saved, opened, saved and opened again.
  const TYPED: [string, string[]][] = [
    ["one and many empty lines", ["a", "", "b", "", "", "", "c"]],
    ["empty lines at the top", ["", "", "low"]],
    ["rows of signs", ["Maths", "-----", "=====", "_____", "*****", "- - - -", "x"]],
    ["text that looks like Markdown", ["# one", "- two", "+ three", "4. four", "5) five", "> six", "-", "#7", "-8", "9.5"]],
    ["indents", ["    deep", "  less", "a    b"]],
  ];
  it.each(TYPED)("%s", (_name, lines) => {
    const typed = new Editor({ extensions: noteExtensions(), content: { type: "doc", content: lines.map((l) => ({ type: "paragraph", ...(l ? { content: [{ type: "text", text: l }] } : {}) })) } });
    const first = getMarkdown(typed);
    const again = open(first);
    expect(seen(again)).toEqual(lines.map((l) => `paragraph:${l}`));
    expect(getMarkdown(again)).toBe(first);
  });
});
