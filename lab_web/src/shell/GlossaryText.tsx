// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { Fragment, useId, useState } from 'react';
import { loadGlossary } from './glossary';
import './help.css';

const BASE = import.meta.env.BASE_URL;
const TERMS: Record<string, string> = {
  'a*': 'A*', amcl: 'AMCL', costmap: 'Costmap', costmaps: 'Costmap', dijkstra: "Dijkstra's algorithm",
  dwa: 'DWA / DWB', dwb: 'DWA / DWB', ekf: 'EKF', lidar: 'LiDAR', nav2: 'Nav2', odometry: 'Odometry',
  'occupancy grid': 'Occupancy grid', 'particle filter': 'Particle filter', pid: 'PID',
  'pure pursuit': 'Pure pursuit', 'ros 2': 'ROS 2', rrt: 'RRT', slam: 'SLAM', tf: 'TF', 'theta*': 'Theta*',
};

export function Term({ term, children }: { term: string; children: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [definition, setDefinition] = useState('');
  const [failed, setFailed] = useState(false);
  return <span className="glossary-term">
    <button type="button" title={`Define ${term}`} aria-label={`${children}, show definition`} aria-expanded={open}
      aria-controls={open ? id : undefined}
      onClick={() => {
        setOpen(!open);
        if (open || definition) return;
        setFailed(false);
        void loadGlossary().then(terms => {
          const match = terms.find(entry => entry.term.toLowerCase() === term.toLowerCase());
          if (match) setDefinition(match.text);
          else setFailed(true);
        }).catch(() => setFailed(true));
      }} onKeyDown={event => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); } }}>
      {children}<span aria-hidden="true"> ⓘ</span>
    </button>
    {open && <span className="glossary-popover" id={id}>
      {definition || (failed ? 'This definition could not load.' : 'Loading definition…')}{' '}
      <a href={`${BASE}?view=help&term=${encodeURIComponent(term)}`}>Glossary</a>
    </span>}
  </span>;
}

const MATCHES = /(?<![\p{L}\p{N}])(?:A\*|AMCL|costmaps?|Dijkstra|DWA|DWB|EKF|LiDAR|Nav2|odometry|occupancy grid|particle filter|PID|pure pursuit|ROS 2|RRT|SLAM|TF|Theta\*)(?![\p{L}\p{N}])/giu;

export function GlossaryText({ text }: { text: string }) {
  let start = 0;
  return <>
    {[...text.matchAll(MATCHES)].map(match => {
      const index = match.index!;
      const before = text.slice(start, index);
      start = index + match[0].length;
      return <Fragment key={index}>{before}<Term term={TERMS[match[0].toLowerCase()]}>{match[0]}</Term></Fragment>;
    })}
    {text.slice(start)}
  </>;
}
