// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: code on paper, the one look of the site's editors (Python in the Algorithm Studio, a robot's file on Build). Its colours: --code-* in design.css. */
import { EditorView } from '@codemirror/view';

/** Long lines go on below: a sentence in the file can be read without scrolling sideways. */
export const paperCode = [EditorView.lineWrapping, EditorView.theme({
  '&': { height: '100%', fontSize: '14px', background: 'var(--panel)', color: 'var(--ink)' },
  '&.cm-focused': { outline: 'none' },   // the box around it shows the focus
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.5' },
  '.cm-gutters': { background: 'var(--panel)', zIndex: '2', color: 'var(--quiet)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { background: 'rgb(20 25 29 / .05)' },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--ink)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { background: '#C5D9F0' },
  '.cm-tooltip': { background: 'var(--page)', border: '1px solid var(--quiet)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--mono)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '6px 10px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--ink)', color: 'var(--page)' },
  '.cm-completionDetail': { fontFamily: 'var(--sans)', fontStyle: 'normal' },
})];
