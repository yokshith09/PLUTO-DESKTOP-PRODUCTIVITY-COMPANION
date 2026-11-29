import { Extension, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import HardBreak from "@tiptap/extension-hard-break";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Markdown } from "@tiptap/markdown";
import Link from "@tiptap/extension-link";
import { Marked } from "marked";

/**
 * The note editor's parts (RichBody), in one place so the Markdown round-trip test
 * (markdownRoundTrip.test.ts) uses exactly what the app uses. Notes are stored as Markdown.
 */

/**
 * Notes are written one thing per line ("Oats\nPeanut butter"). In Markdown a single line break is
 * a space, which would run such a note into one line; here it stays a line break and is saved
 * back as a plain line break, so the note's text does not change.
 */
const LineBreak = HardBreak.extend({
  renderMarkdown: () => "\n",
});

/** Ctrl/Cmd+Enter ticks the checklist line you are on. */
const TickShortcut = Extension.create({
  name: "tickShortcut",
  addKeyboardShortcuts() {
    return {
      "Mod-Enter": () => {
        const { $from } = this.editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const n = $from.node(d);
          if (n.type.name === "taskItem") {
            const pos = $from.before(d);
            this.editor.view.dispatch(this.editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, checked: !n.attrs.checked }));
            return true;
          }
        }
        return false;
      },
    };
  },
});


/**
 * The Markdown reader for notes: GitHub-style Markdown, a single line break stays a line break,
 * and HTML in a note is kept as the text you typed (never turned into formatting). Its own
 * instance, so nothing else's Markdown settings change.
 */
function noteMarked() {
  return new Marked({ gfm: true, breaks: true, tokenizer: { html: () => undefined, tag: () => undefined } });
}

/** A link whose text is its own address is saved as the bare address, as it was typed. */
const NoteLink = Link.extend({
  renderMarkdown(node, h, ctx) {
    const attrs = (node.attrs ?? {}) as { href?: string; title?: string };
    const href = attrs.href ?? "";
    const text = h.renderChildren(node);
    // Marks are written around their text; the text itself is in ctx.meta.markText.
    if ((ctx as { meta?: { markText?: string } } | undefined)?.meta?.markText === href) return text;
    return attrs.title ? `[${text}](${href} "${attrs.title}")` : `[${text}](${href})`;
  },
});

export function noteExtensions() {
  return [
    StarterKit.configure({ heading: { levels: [1, 2, 3] }, hardBreak: false, link: false, trailingNode: false }),
    NoteLink.configure({ openOnClick: false, autolink: false, linkOnPaste: true }),
    LineBreak,
    TaskList,
    TaskItem.configure({ nested: true }),
    Markdown.configure({ marked: noteMarked() as never }),
    TickShortcut,
  ];
}

/** The note as Markdown, without blank lines at the end (notes were always saved without them). */
export const getMarkdown = (e: Editor): string => e.getMarkdown().replace(/\n+$/, "");
