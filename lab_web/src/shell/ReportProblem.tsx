// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { REPO_BLOB_URL } from '../../site.config';
import { documentBuild } from '../offline/updates';
import './help.css';

const REPOSITORY = REPO_BLOB_URL.replace(/\/blob\/main\/$/, '');
const ROUTES = new Set(['play', 'concepts', 'learn', 'workbench', 'live', 'help', 'about', 'privacy', 'licences', 'arena', 'compare']);

export function ReportProblem() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const modal = dialog.current;
    modal?.showModal();
    return () => { modal?.close(); trigger.current?.focus(); };
  }, [open]);
  const hide = () => setOpen(false);
  const link = new URL(REPOSITORY + '/issues/new');
  link.searchParams.set('title', 'COCO Lab problem report');
  link.searchParams.set('body', text);
  return <>
    <button ref={trigger} type="button" onClick={() => {
      const view = new URLSearchParams(location.search).get('view') ?? '';
      setText(`What happened?\n\nWhat did you expect?\n\nPage: ${ROUTES.has(view) ? view : 'Home or shared page'}\nBuild: ${documentBuild()?.slice(0, 12) ?? 'development'}\nScreen: ${innerWidth} × ${innerHeight} CSS pixels\n`);
      setOpen(true);
    }}>Report a problem</button>
    {open && <dialog ref={dialog} className="help-dialog" aria-labelledby="report-title" onKeyDown={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); hide(); }}>
      <header><h2 id="report-title">Report a problem</h2><button type="button" onClick={hide}>Close</button></header>
      <p>Edit the text before opening GitHub. You choose when to submit the issue there.</p>
      <label>Issue text<textarea value={text} maxLength={1500} onChange={event => setText(event.target.value)} rows={9} /></label>
      <p><a href={link.href} target="_blank" rel="noopener noreferrer">Open a new GitHub issue</a></p>
    </dialog>}
  </>;
}
