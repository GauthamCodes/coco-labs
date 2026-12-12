// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V6.4: the Learners' path inside Compare (`&path=`): which step this is, why the robots move differently, and the next step. */
import { useState } from 'react';
import { compareHref, nextStep, stepOf, storyHref } from './algorithmsPath';
const BASE = import.meta.env.BASE_URL;

export function PathCaption() {
  const step = stepOf(new URLSearchParams(location.search).get('path'));
  // on a phone the caption would cover most of the map: it starts folded there
  const [open, setOpen] = useState(() => window.innerWidth > 700);
  if (!step) return null;
  const next = nextStep(step);
  const onStory = new URLSearchParams(location.search).get('tour') === step.story;
  return <div className="compare-path" data-testid="compare-path" role="note" aria-label="Learner path step">
    <div className="compare-path-head">
      <a href={`${BASE}?view=algorithms`}>← The path</a>
      <strong>{step.title}</strong>
      {next && <a href={`${BASE}${compareHref(next)}`} data-testid="compare-path-next" title={`Next: ${next.title}`}>Next →</a>}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide why' : 'Why do they differ?'}</button>
    </div>
    {open && <>
      <p data-testid="compare-path-why">{step.why}</p>
      <p className="compare-path-watch">Watch: {step.watch.join(' · ')}.</p>
      <p className="compare-path-links">
        {onStory ? <a href={`${BASE}${compareHref(step)}`}>Back to the model comparison</a> : <a href={`${BASE}${storyHref(step)}`}>What happened in the real ROS 2 stack (recorded)</a>}
        {next && <> · Next: {next.title}</>}
      </p>
    </>}
  </div>;
}
