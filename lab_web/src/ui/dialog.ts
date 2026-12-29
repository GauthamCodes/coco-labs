// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type {KeyboardEvent} from 'react';
/** Native dialogs can focus the document after their last control in some browsers. */
export function trapDialogTab(event:KeyboardEvent<HTMLDialogElement>){
 if(event.key!=='Tab'||event.ctrlKey||event.metaKey||event.altKey)return;
 // QA 2026-12-29: a text box is a control too (Shift+Tab from "Report a problem"'s went to its last button), and focus on none of them is left to the browser
 const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],summary,[tabindex]')].filter(element=>element.tabIndex>=0&&!element.hasAttribute('disabled')&&element.getClientRects().length>0);
 const index=controls.indexOf(document.activeElement as HTMLElement);
 if(index<0)return;
 if(event.shiftKey&&index===0){event.preventDefault();controls.at(-1)?.focus();}
 else if(!event.shiftKey&&index===controls.length-1){event.preventDefault();controls[0]?.focus();}
}

/**
 * A press that closes a dialog: beside its box, on the backdrop. A press on the dialog element itself is no such press when it lies
 * inside the box, as on its scroll bar or its border (QA 2026-12-29: that closed "Report a problem", and its text was lost).
 */
export const besideDialog = (box: { left: number; top: number; right: number; bottom: number }, x: number, y: number) =>
  x < box.left || x > box.right || y < box.top || y > box.bottom;
