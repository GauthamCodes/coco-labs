// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { ModeNav } from '../ui/ModeNav';
import { loadGlossary } from './glossary';
import type { GlossaryTerm } from '../course/types';
import './help.css';

const FAQ = [
  ['Can I use COCO Lab without a robot?', 'Yes. Play, Learn, Concepts and Research work with the browser model. You only need a ROS 2 setup to connect a live robot or simulator.'],
  ['What do MODEL, STACK and LIVE mean?', 'MODEL is the browser model. STACK is data recorded from ROS 2 in Gazebo. LIVE comes over a connection from a ROS 2 process that is running now.'],
  ['Where should I start?', 'Drive for a moment in Play, or try the first wheel-motion playground in Explore concepts. In Learn you can make a prediction and check it straight away.'],
  ['Can I use my own planner?', 'Yes. Open Algorithm Studio from Research or the tools list. Load a starter, change it and run it in the browser.'],
  ['What if the robot view stays empty?', 'Try restarting the page. If 3D is unavailable, open Explore concepts or Learn. Both work without a 3D view.'],
  ['What is saved on this device?', 'COCO Lab saves your settings, course progress and Studio edits in this browser. You can clear that data using your browser’s site settings.'],
] as const;

export function HelpPage() {
  const [terms, setTerms] = useState<GlossaryTerm[] | null>(null);
  const [search, setSearch] = useState(new URLSearchParams(location.search).get('term') ?? '');
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let mounted = true;
    void loadGlossary().then(entries => { if (mounted) setTerms(entries); })
      .catch(() => { if (mounted) setFailed(true); });
    return () => { mounted = false; };
  }, [attempt]);
  const query = search.trim().toLowerCase();
  const visible = terms?.filter(term => term.term.toLowerCase().includes(query) || term.text.toLowerCase().includes(query));
  return <main className="about-page help-page">
    <ModeNav current="about" />
    <h1>Help and glossary</h1>
    <section aria-labelledby="faq-title">
      <h2 id="faq-title">Frequently asked questions</h2>
      {FAQ.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
    </section>
    <section aria-labelledby="glossary-title">
      <h2 id="glossary-title">Glossary</h2>
      <label>Search terms<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
      {!terms && !failed && <p role="status">Loading terms…</p>}
      {failed && <p><span role="alert">The glossary could not load.</span>{' '}
        <button type="button" onClick={() => { setFailed(false); retry(n => n + 1); }}>Try again</button></p>}
      {visible?.length === 0 && <p role="status">No terms match. Try a shorter search.</p>}
      <dl>{visible?.map(term => <div key={term.term}><dt>{term.term}</dt><dd>{term.text}</dd></div>)}</dl>
    </section>
  </main>;
}
