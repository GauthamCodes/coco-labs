// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: code on a panel, the one look of the site's editors (Python in the Algorithm Studio, a robot's file on Build). Its colours are design.css's. */
import { RangeSetBuilder } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';

const further: Record<number, Decoration> = {};
/** Where a line goes on below, it stands two letters further in than it began, so that it does not look like the next line. */
function hanging(view: EditorView): DecorationSet {
  const made = new RangeSetBuilder<Decoration>();
  let last = -1;
  for (const { from, to } of view.visibleRanges) for (let at = from; at <= to;) {
    const line = view.state.doc.lineAt(at), n = /^ */.exec(line.text)![0].length + 2;
    if (line.from > last) made.add(line.from, line.from, further[n] ??= Decoration.line({ attributes: { style: `padding-left:calc(6px + ${n}ch);text-indent:-${n}ch` } }));
    last = line.from; at = line.to + 1;
  }
  return made.finish();
}
const goesOn = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = hanging(view); }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.decorations = hanging(u.view); }
}, { decorations: (v) => v.decorations });

/** Long lines go on below: a sentence in the file can be read without scrolling sideways. */
export const paperCode = [EditorView.lineWrapping, goesOn, EditorView.theme({
  '&': { height: '100%', fontSize: '16px', background: 'var(--panel)', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },   // the box around it shows the focus
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.65' },
  '.cm-gutters': { background: 'var(--panel)', zIndex: '2', color: 'var(--quiet)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { background: 'rgb(241 245 248 / .05)' },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--ink)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { background: 'var(--marked)' },
  '.cm-tooltip': { background: 'var(--page)', border: '1px solid var(--quiet)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--mono)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '6px 10px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--ink)', color: 'var(--page)' },
  '.cm-completionDetail': { fontFamily: 'var(--sans)', fontStyle: 'normal' },
})];
