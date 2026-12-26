// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Report a problem: a text to finish, and GitHub's own form with it filled in. Nothing is sent from here. */
import { addressFor, entryRoute } from '../publicPages';
import { useState } from 'react';
import { REPO_BLOB_URL } from '../../site.config';
import { Dialog } from '../design/Dialog';
import { documentBuild } from '../offline/updates';

const REPOSITORY = REPO_BLOB_URL.replace(/\/blob\/main\/$/, '');
/** The page is named by its public address or its kind, never by what the visitor's own link says after that: it can hold answers or a code. */
const ROUTES = new Set(['play', 'learn', 'urdf', 'workbench', 'research', 'casefiles', 'compare', 'arena', 'live', 'ros2', 'directory', 'help', 'about', 'privacy', 'licences']);

export function ReportProblem() {
  const [text, setText] = useState<string | null>(null);
  const link = new URL(REPOSITORY + '/issues/new');
  link.searchParams.set('title', 'COCO Lab problem report');
  link.searchParams.set('body', text ?? '');
  return <>
    <button type="button" className="cl-btn cl-btn--line pg-report" onClick={() => {
      const q = entryRoute(window.location), view = q.get('view') ?? '', page = addressFor(new URLSearchParams([...q].filter(([word]) => ['view', 'lesson', 'question', 'tab'].includes(word))));
      setText(`What happened?\n\nWhat did you expect?\n\nPage: ${view && page ? page : ROUTES.has(view) ? view : 'Home or shared page'}\nBuild: ${documentBuild()?.slice(0, 12) ?? 'development'}\nScreen: ${innerWidth} × ${innerHeight} CSS pixels\n`);
    }}>Report a problem</button>
    {text !== null && <Dialog title="Report a problem" testId="report" onClose={() => setText(null)}>
      <p>Tell us here what happened. Then GitHub opens with your text, and you send it there. You need a GitHub account, and everybody can read the report.</p>
      <label className="cl-field">What to report<textarea value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} rows={9} /></label>
      <p><a className="cl-btn" href={link.href} target="_blank" rel="noopener noreferrer">Go on to GitHub</a></p>
    </Dialog>}
  </>;
}
