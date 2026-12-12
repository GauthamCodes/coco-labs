// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { readPref, writePref } from '../prefs';
import type { HelpArea } from './help';
import { intentHref } from './intent';
import './help.css';

const BASE = import.meta.env.BASE_URL;
const GUIDE: Record<HelpArea, { title: string; text: string; first: string }> = {
  home: { title: 'Find a place to start', text: 'COCO Lab lets you drive, learn and test in the browser.',
    first: 'Pick Play to drive, or Explore concepts to change one setting and see what happens.' },
  play: { title: 'Drive a robot', text: 'Pick a world and drive. Challenges give you a job to finish, each about one idea: open them from the flag button while you drive.',
    first: 'Drag the joystick, or use the arrow keys or W, A, S and D. Use Stop to hold still. To start again, choose Restart run in the pause menu, or press N on a keyboard.' },
  concepts: { title: 'Change one thing', text: 'Each playground answers one question with a small model.',
    first: 'Open the playground for wheel motion. Slow one wheel and watch the path bend.' },
  learn: { title: 'Learn by trying', text: 'Start by predicting what the robot will do. Then watch and test your answer.',
    first: 'Pick an answer to the first question. Read the feedback before you move to Observe.' },
  research: { title: 'Answer a research question', text: 'The Workbench runs the same cases for both methods and shows the results.',
    first: 'Choose a prepared question. Try the quick run, then open the answer and any failed runs.' },
  connect: { title: 'See ROS 2 messages', text: 'Connect to a bridge that sends messages from a robot or simulator.',
    first: 'Use the COCO container checklist or open the connection for your own ROS 2 setup.' },
  about: { title: 'Check what you are seeing', text: 'MODEL is the browser model. STACK is a recording. LIVE comes from a connected ROS 2 process.',
    first: 'Open a lesson or a recording to see where each claim came from.' },
};

const TOURS = {
  play: { title: 'I want to play', link: intentHref('play'), label: 'Start Free Drive', steps: [
    'Open Free Drive in the Depot.', 'Try the joystick or arrow keys. Use Stop when you want the robot to hold still.',
    'Switch from Game to Sim to see the robot’s laser and map.',
  ] },
  learn: { title: 'I want to learn', link: intentHref('learn'), label: 'Open the first lesson', steps: [
    'Make a prediction about two ways to find a path.', 'Watch the paths and see how many squares each method checked.',
    'Use Explore concepts to change the walls and compare the methods again.',
  ] },
  research: { title: 'I want to test an idea', link: intentHref('research'), label: 'Choose a question', steps: [
    'Pick a prepared question in Research.', 'Run the quick experiment and read the answer.',
    'Open a failed run or copy the reproduce link to check the result yourself.',
  ] },
  connect: { title: 'I want to connect ROS 2', link: BASE + '?view=concepts&topic=ros2', label: 'Follow the ROS 2 guide', steps: [
    'Choose a message in the ROS 2 guide.', 'Start your simulator or robot and its message bridge, then connect.',
    'Check the topics and frames the browser actually receives before you record a comparison.',
  ] },
} as const;
type Tour = keyof typeof TOURS;
const tourIds = Object.keys(TOURS) as Tour[];
const seenTours = (): Tour[] => readPref('tours', [], (value): value is Tour[] =>
  Array.isArray(value) && value.every(key => typeof key === 'string' && Object.hasOwn(TOURS, key)));

export default function HelpDialog({ area, onClose }: { area: HelpArea; onClose: () => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [tour, setTour] = useState<Tour | null>(null);
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(seenTours);
  useEffect(() => {
    const dialog = sheet.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => { dialog?.close(); previous?.focus(); };
  }, []);
  const save = (id: Tour) => {
    const next = [...new Set([...seen, id])];
    setSeen(next);
    writePref('tours', next);
  };
  const start = tour && TOURS[tour];
  return <dialog ref={sheet} className="help-dialog" aria-labelledby="help-dialog-title" onCancel={e => { e.preventDefault(); onClose(); }}>
    <header><h2 id="help-dialog-title">{start ? start.title : GUIDE[area].title}</h2>
      <button type="button" onClick={onClose}>Close</button>
    </header>
    {start && tour ? <>
      <p className="help-step">Step {step + 1} of {start.steps.length}</p>
      <p aria-live="polite">{start.steps[step]}</p>
      <div className="help-options">
        <button type="button" disabled={step === 0} onClick={() => setStep(n => n - 1)}>Back</button>
        {step + 1 === start.steps.length
          ? <a href={start.link} onClick={() => { save(tour); onClose(); }}>{start.label}</a>
          : <button type="button" onClick={() => setStep(n => n + 1)}>Next</button>}
        <button type="button" onClick={() => { save(tour); setTour(null); }}>Skip tour</button>
      </div>
    </> : <>
      <p>{GUIDE[area].text}</p>
      <p><strong>Try first</strong> · {GUIDE[area].first}</p>
      <h3>Getting started</h3>
      <ul className="help-tours">{tourIds.map(id => <li key={id}>
        <button type="button" onClick={() => { setTour(id); setStep(0); }}>{TOURS[id].title}{seen.includes(id) ? ' · replay tour' : ''}</button>
      </li>)}</ul>
      <a href={BASE + '?view=help'} onClick={onClose}>Frequently asked questions and glossary</a>
    </>}
  </dialog>;
}
