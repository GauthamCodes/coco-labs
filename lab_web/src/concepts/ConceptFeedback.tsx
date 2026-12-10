// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useId, useState } from 'react';
import { readPref, writePref } from '../prefs';
import { CONCEPTS } from './content';

type Feedback = { clear: boolean; note: string };
type Responses = Record<string, Feedback>;
const limit = 1000;

function readFeedback(): Responses {
  return readPref<Responses>('concept-feedback', {}, (value): value is Responses =>
    typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.entries(value).every(([key, answer]) => Object.hasOwn(CONCEPTS, key) &&
      typeof answer?.clear === 'boolean' && typeof answer.note === 'string' && answer.note.length <= limit));
}

function downloadFeedback(responses: Responses) {
  const content = JSON.stringify({ version: 1, playgrounds: responses }, null, 2) + '\n';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  link.download = 'coco-lab-playground-feedback.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function ConceptFeedback({ topic }: { topic: string }) {
  const [responses, setResponses] = useState(readFeedback);
  const [clear, setClear] = useState(responses[topic]?.clear ?? null);
  const [note, setNote] = useState(responses[topic]?.note ?? '');
  const [status, setStatus] = useState('');
  const noteId = useId();
  return <details className="concept-feedback">
    <summary>Was this clear?</summary>
    <p>Your feedback stays in this browser. You can download a copy.</p>
    <form onSubmit={event => {
      event.preventDefault();
      if (clear === null) return;
      const next = { ...readFeedback(), ...responses, [topic]: { clear, note: note.trim() } };
      setResponses(next);
      setStatus(writePref('concept-feedback', next)
        ? 'Feedback saved on this device.'
        : 'Your browser blocked storage. You can still download this feedback now.');
    }}>
      <div className="concept-feedback-votes" role="group" aria-label="Was this clear?">
        <button type="button" aria-pressed={clear === true} onClick={() => { setClear(true); setStatus(''); }}><span aria-hidden>👍</span> Yes</button>
        <button type="button" aria-pressed={clear === false} onClick={() => { setClear(false); setStatus(''); }}><span aria-hidden>👎</span> No</button>
      </div>
      <label htmlFor={noteId}>Note (optional)</label>
      <textarea id={noteId} rows={3} maxLength={limit} value={note} onChange={event => { setNote(event.target.value); setStatus(''); }} />
      <div className="concept-feedback-votes">
        <button type="submit" disabled={clear === null}>Save feedback</button>
        {Object.keys(responses).length > 0 && <button type="button" onClick={() => downloadFeedback({ ...responses, ...readFeedback() })}>Download feedback</button>}
      </div>
      <p role="status">{status}</p>
    </form>
  </details>;
}
