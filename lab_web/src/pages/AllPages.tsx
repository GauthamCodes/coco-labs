// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: everything on this site in one list, a line for each: the four places of the header with what is in them, and the pages
 * about the site itself. What has left a shorter list (challenges, tools, a question) still stands here.
 */
import { REPO_BLOB_URL } from '../../site.config';
import { ALSO, challenges } from '../game/challenges';
import { QUESTIONS } from '../workbench/questions';
import { GROUPS } from '../workbench/ResearchHome';
import { TABS } from '../workbench/tabs';
import './pages.css';

const BASE = import.meta.env.BASE_URL, REPO = REPO_BLOB_URL.replace(/\/blob\/main\/$/, '');
export interface Entry { name: string; says: string; href: string }
const editor = TABS.find((t) => t.id === 'editor')!, listed: readonly string[] = GROUPS.flatMap((g) => g.ids);

export const PAGES: readonly { title: string; of: readonly Entry[] }[] = [
  { title: 'Drive', of: [
    { name: 'Choose a world', href: `${BASE}?view=play`, says: 'The two worlds, and three challenges that start at once.' },
    { name: 'Drive in the Depot', href: `${BASE}?view=play&game=free&world=depot`, says: 'A 48 by 32 metre warehouse with racks and forklifts.' },
    { name: 'Drive on the Proving Ground', href: `${BASE}?view=play&game=free&world=proving`, says: 'A 24 by 18 metre test floor. Its ramps stop COCO like walls, but COCO can drive up the one in the Depot.' },
    ...challenges(BASE).map((c) => ({ name: c.title, says: c.text, href: c.href })),
    // the header puts Draw a world under Drive, and so does its own way back (Gautham, 2026-12-25)
    { name: editor.label, href: BASE + editor.href, says: editor.says },
    { name: 'Run real ROS 2', href: `${BASE}?view=ros2`, says: 'COCO’s own robot software, driving it in the Gazebo simulator on a computer that GitHub lends you.' },
  ] },
  { title: 'More to do in the two worlds', of: ALSO(BASE) },
  { title: 'Learn', of: [
    { name: 'How a robot finds its way', href: `${BASE}?view=learn`, says: 'A book in fourteen chapters. Each begins with a question and has something to try.' },
    { name: 'Write it yourself', href: `${BASE}?view=learn&page=write`, says: 'Ten pieces of a robot in Python, tested in your browser.' },
    { name: 'What the words mean', href: `${BASE}?view=learn&page=glossary`, says: 'The robotics words on this site, each in a sentence or two.' },
    { name: 'Your progress', href: `${BASE}?view=learn&page=progress`, says: 'What you have done so far, and how to save a copy of it.' },
    { name: 'For teachers', href: `${BASE}?view=learn&page=teacher`, says: 'Put chapters together for a class, and check what students send back.' },
  ] },
  { title: 'Build', of: [
    { name: 'COCO, part by part', href: `${BASE}?view=urdf`, says: 'Pull the robot apart, change it, and see the lines of its file that change with it. Or load a robot of your own.' },
  ] },
  { title: 'Research', of: [
    { name: 'Seven questions about robots', href: `${BASE}?view=workbench`, says: 'Each with its answer, and every run behind it.' },
    ...QUESTIONS.filter((q) => !listed.includes(q.id)).map((q) => ({ name: q.question, says: 'Every run behind that answer.', href: `${BASE}?view=workbench&question=${q.id}` })),
    ...TABS.filter((t) => t.id !== 'editor').map((t) => ({ name: t.label, href: BASE + t.href, says: t.says })),
  ] },
  { title: 'About this site', of: [
    { name: 'About COCO Lab', href: `${BASE}?view=about`, says: 'What COCO is, that all of it is simulated, and how to cite it.' },
    { name: 'Help', href: `${BASE}?view=help`, says: 'Short answers to common questions.' },
    { name: 'Privacy', href: `${BASE}?view=privacy`, says: 'What your browser keeps, and how to clear it.' },
    { name: 'Licences', href: `${BASE}?view=licences`, says: 'You may use, change and share COCO Lab. The other people whose work is in it.' },
    { name: 'The first labs', href: `${BASE}v1/`, says: 'Version 1 of this site, kept just as it was.' },
    { name: 'The code', href: REPO, says: 'Everything here is on GitHub.' },
  ] },
];

export function AllPages() {
  return <main className="rs pg" data-testid="directory">
    <div className="rs-top"><h1>Everything on this site</h1></div>
    <nav aria-label="Everything on this site">{PAGES.map((g, i) => <section key={g.title} className="rs-group" aria-labelledby={`all-${i}`}>
      <h2 id={`all-${i}`}>{g.title}</h2>
      <ul className="rs-list">{g.of.map((e) => <li key={e.name}><a href={e.href}><span className="rs-q">{e.name}</span><span className="rs-says">{e.says}</span></a></li>)}</ul>
    </section>)}</nav>
  </main>;
}
