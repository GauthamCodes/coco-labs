// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.3: the URDF Studio's XML editor: CodeMirror 6 with @codemirror/lang-xml (MIT), the same look as the
 * Algorithm Studio's editor. Findings from checkUrdf appear as markers on their lines.
 */
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { xml } from '@codemirror/lang-xml';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

const night = HighlightStyle.define([
  { tag: [t.tagName, t.angleBracket], color: 'var(--code-fn, #7cc7ff)' },
  { tag: t.attributeName, color: 'var(--accent, #ffb547)' },
  { tag: t.attributeValue, color: 'var(--code-str, #9ad7a0)' },
  { tag: t.comment, color: 'var(--muted, #8a97a6)', fontStyle: 'italic' },
  { tag: t.processingInstruction, color: 'var(--muted, #8a97a6)' },
  { tag: t.content, color: 'var(--fg, #e8eef5)' },
]);

export interface XmlEditor {
  view: EditorView;
  text(): string;
  setText(s: string): void;
  mark(diags: { line: number; message: string; level: 'error' | 'warning' }[]): void;
  goto(line: number): void;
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
        highlightActiveLine(), xml(), syntaxHighlighting(night), lintGutter(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorState.tabSize.of(2),
        EditorView.updateListener.of((u) => { if (u.docChanged && !silent) onChange(u.state.doc.toString()); }),
        EditorView.contentAttributes.of({ 'aria-label': 'The robot description (URDF XML)', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
        EditorView.theme({
          '&': { height: '100%', fontSize: '12.5px', background: 'var(--panel, #121a22)', color: 'var(--fg, #e8eef5)' },
          '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.5' },
          '.cm-gutters': { background: 'var(--panel, #121a22)', zIndex: '2', color: 'var(--muted, #8a97a6)', border: 'none' },
          '.cm-activeLine': { background: 'rgba(255,255,255,0.04)' }, '.cm-activeLineGutter': { background: 'rgba(255,255,255,0.06)' },
          '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--accent, #ffb547)' },
          '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { background: 'rgba(124,199,255,0.25)' },
        }, { dark: true }),
      ],
    }),
  });
  return {
    view,
    text: () => view.state.doc.toString(),
    setText: (s) => { silent = true; view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: s } }); silent = false; },
    mark: (diags) => {
      const out: Diagnostic[] = [];
      for (const d of diags) {
        const n = Math.min(Math.max(1, d.line || 1), view.state.doc.lines);
        const line = view.state.doc.line(n);
        out.push({ from: line.from, to: line.to, severity: d.level, message: d.message });
      }
      view.dispatch(setDiagnostics(view.state, out));
    },
    goto: (n) => {
      const line = view.state.doc.line(Math.min(Math.max(1, n), view.state.doc.lines));
      view.dispatch({ selection: { anchor: line.from, head: line.to }, scrollIntoView: true });
    },
    destroy: () => view.destroy(),
  };
}
