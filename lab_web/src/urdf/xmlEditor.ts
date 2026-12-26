// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.3: the URDF Studio's XML editor: CodeMirror 6 with @codemirror/lang-xml (MIT). Findings from checkUrdf appear as
 * markers on their lines. V9: on paper, like the Algorithm Studio's; a long note in the file shows how long it is, and
 * opens when pressed.
 */
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { xml } from '@codemirror/lang-xml';
import { bracketMatching, codeFolding, foldEffect, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { paperCode } from '../design/paper_code';

const colours = HighlightStyle.define([
  { tag: [t.tagName, t.angleBracket], color: 'var(--code-fn)' },
  { tag: t.attributeValue, color: 'var(--code-str)' },
  { tag: [t.comment, t.processingInstruction], color: 'var(--quiet)' },
]);

/** a note of this many lines or more is folded, and so is one before anything else: it is about how the file was made */
const LONG_NOTE = 5;
const notes = codeFolding({
  preparePlaceholder: (state, { from, to }) => state.doc.lineAt(to).number - state.doc.lineAt(from).number + 1,
  placeholderDOM: (_view, open, lines: number) => {
    const b = document.createElement('button');
    Object.assign(b, { type: 'button', className: 'ur-long-note', textContent: lines === 1 ? 'a note' : `a note, ${lines} lines`, onclick: open });
    return b;
  },
});

/** the number to change first, on its own ground: it stays marked while it is typed over */
const spotted = StateEffect.define<{ from: number; to: number } | null>();
const spots = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (was, tr) => { let now = was.map(tr.changes); for (const e of tr.effects) if (e.is(spotted)) now = e.value ? Decoration.set([Decoration.mark({ class: 'ur-spot', inclusive: true }).range(e.value.from, e.value.to)]) : Decoration.none; return now; },
  provide: (f) => EditorView.decorations.from(f),
});

export interface XmlEditor {
  view: EditorView;
  text(): string;
  setText(s: string): void;
  mark(diags: { line: number; message: string; level: 'error' | 'warning' }[]): void;
  goto(line: number): void;
  /** mark the value of `name` in this stretch of the file, or nothing; `show`: bring it into sight, with what stands before it */
  spot(at: { start: number; end: number; name: string } | null, show?: boolean): void;
  destroy(): void;
}

export function createXmlEditor(parent: HTMLElement, doc: string, onChange: (s: string) => void): XmlEditor {
  let silent = false;
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        lineNumbers(), highlightActiveLineGutter(), history(), drawSelection(), indentOnInput(), bracketMatching(),
        highlightActiveLine(), xml(), syntaxHighlighting(colours), lintGutter(), notes, spots,
        keymap.of([...foldKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorState.tabSize.of(2),
        EditorView.updateListener.of((u) => { if (u.docChanged && !silent) onChange(u.state.doc.toString()); }),
        EditorView.contentAttributes.of({ 'aria-label': 'The robot’s file (URDF, in XML)', 'aria-describedby': 'code-leave', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', tabindex: '0' }),
        paperCode,
      ],
    }),
  });
  /** fold the long notes that touch from..to */
  const fold = (from: number, to: number) => {
    const effects = [...view.state.doc.toString().matchAll(/<!--([\s\S]*?)-->/g)].filter((m) => m.index <= to && m.index + m[0].length >= from && (m.index === 0 || m[1].split('\n').length >= LONG_NOTE))
      .map((m) => foldEffect.of({ from: m.index + 4, to: m.index + m[0].length - 3 }));
    if (effects.length) view.dispatch({ effects });
  };
  fold(0, doc.length);
  return {
    view,
    text: () => view.state.doc.toString(),
    // only what differs is replaced: the place, the opened notes and "undo" stay
    setText: (s) => {
      const old = view.state.doc.toString();
      if (old === s) return;
      let a = 0, z = 0;
      while (a < old.length && a < s.length && old[a] === s[a]) a++;
      while (z < old.length - a && z < s.length - a && old[old.length - 1 - z] === s[s.length - 1 - z]) z++;
      silent = true;
      view.dispatch({ changes: { from: a, to: old.length - z, insert: s.slice(a, s.length - z) } });
      silent = false;
      fold(a, s.length - z);
    },
    mark: (diags) => {
      const out: Diagnostic[] = [];
      for (const d of diags) {
        const line = view.state.doc.line(Math.min(Math.max(1, d.line || 1), view.state.doc.lines));
        out.push({ from: line.from, to: line.to, severity: d.level, message: d.message });
      }
      view.dispatch(setDiagnostics(view.state, out));
    },
    goto: (n) => {
      const line = view.state.doc.line(Math.min(Math.max(1, n), view.state.doc.lines));
      view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 6 }) });
    },
    spot: (at, show = false) => {
      const { doc } = view.state;
      let found: { from: number; to: number } | null = null;
      if (at) {
        const m = new RegExp(`\\b${at.name}\\s*=\\s*"([^"]*)"`).exec(doc.sliceString(at.start, Math.min(at.end, doc.length)));
        if (m) { const start = at.start + m.index + m[0].length - 1 - m[1].length; found = { from: start, to: start + m[1].length }; }
      }
      const is = found && found.to > found.from ? found : null;
      view.dispatch({ effects: [spotted.of(is), ...(is && show ? [EditorView.scrollIntoView(is.from, { y: 'end', yMargin: 110 })] : [])] });
      // the first line on show is a whole one
      if (is && show) requestAnimationFrame(() => { const at = view.scrollDOM, { top } = view.lineBlockAtHeight(at.scrollTop - view.documentPadding.top); at.scrollTop = top + view.documentPadding.top; });
    },
    destroy: () => view.destroy(),
  };
}
