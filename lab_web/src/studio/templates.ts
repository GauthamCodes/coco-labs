// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R2.3: the Algorithm Studio's starter files: coco_lab/coco_lab/templates/*.py, the very files
 * the native parity check runs (tools/r2/parity.mjs), imported as text. Never modules here.
 */
import plannerAstar from '../../../coco_lab/coco_lab/templates/planner_astar.py?raw';
import plannerGreedy from '../../../coco_lab/coco_lab/templates/planner_greedy.py?raw';
import plannerEmpty from '../../../coco_lab/coco_lab/templates/planner_empty.py?raw';
import controllerPurePursuit from '../../../coco_lab/coco_lab/templates/controller_pure_pursuit.py?raw';
import controllerEmpty from '../../../coco_lab/coco_lab/templates/controller_empty.py?raw';
import localiserParticleFilter from '../../../coco_lab/coco_lab/templates/localiser_particle_filter.py?raw';
import localiserEmpty from '../../../coco_lab/coco_lab/templates/localiser_empty.py?raw';
import teachHeuristic from '../../../coco_lab/coco_lab/templates/teach_heuristic.py?raw';
import teachTuneDwa from '../../../coco_lab/coco_lab/templates/teach_tune_dwa.py?raw';

export type Kind = 'planner' | 'controller' | 'localiser';
export type StudioFamily = 'planning' | 'control' | 'localisation';
export const FAMILY_OF: Record<Kind, StudioFamily> = { planner: 'planning', controller: 'control', localiser: 'localisation' };

export interface Template { id: string; label: string; kind: Kind; source: string; blurb: string; teaching?: boolean }

export const TEMPLATES: Template[] = [
  { id: 'planner_astar', label: 'Planner: A*', kind: 'planner', source: plannerAstar, blurb: 'A* on Nav2’s costmap, well commented.' },
  { id: 'planner_greedy', label: 'Planner: greedy best-first', kind: 'planner', source: plannerGreedy, blurb: 'Fast, few expansions, not optimal.' },
  { id: 'planner_empty', label: 'Planner: empty', kind: 'planner', source: plannerEmpty, blurb: 'The contract and a straight line to replace.' },
  { id: 'controller_pure_pursuit', label: 'Controller: pure pursuit', kind: 'controller', source: controllerPurePursuit, blurb: 'Chase a point one lookahead along the path.' },
  { id: 'controller_empty', label: 'Controller: empty', kind: 'controller', source: controllerEmpty, blurb: 'The contract and a go-to-goal start.' },
  { id: 'localiser_particle_filter', label: 'Localiser: particle filter', kind: 'localiser', source: localiserParticleFilter, blurb: 'A minimal Monte Carlo localisation.' },
  { id: 'localiser_empty', label: 'Localiser: empty', kind: 'localiser', source: localiserEmpty, blurb: 'The contract and dead reckoning.' },
  { id: 'teach_heuristic', label: 'Try it yourself: write the heuristic', kind: 'planner', source: teachHeuristic, blurb: 'A* with its heuristic left to you.', teaching: true },
  { id: 'teach_tune_dwa', label: 'Try it yourself: tune DWA', kind: 'controller', source: teachTuneDwa, blurb: 'DWA with its critic weights exposed.', teaching: true },
];

export const templateById = (id: string): Template | undefined => TEMPLATES.find((t) => t.id === id);

/** The source with every string's and comment's text blanked (newlines kept), so that a docstring is not read as code. */
function codeOnly(source: string): string {
  let out = '', i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '#') { const e = source.indexOf('\n', i); i = e < 0 ? source.length : e; continue; }
    if (ch !== '"' && ch !== "'") { out += ch; i += 1; continue; }
    const q = source.startsWith(ch.repeat(3), i) ? ch.repeat(3) : ch;
    let j = i + q.length;
    while (j < source.length && !source.startsWith(q, j) && !(q.length === 1 && source[j] === '\n')) j += source[j] === '\\' ? 2 : 1;
    j = Math.min(source.length, j + (source.startsWith(q, j) ? q.length : 0));
    out += `${q}${source.slice(i + q.length, j).replace(/[^\n]/g, ' ')}`;
    i = j;
  }
  return out;
}

/**
 * Which contract a file implements (the worker's guard decides for real; this picks the family to offer).
 * Like the guard it counts names bound at the module's top: a def there or in an if/try/with/for block there,
 * not in a function or a class, and not in a string; an assignment (`plan = _astar`) counts when no def decides.
 */
export function kindOf(source: string): Kind | null {
  const names = ['plan', 'control', 'localise'] as const;
  const defs = new Set<string>(), bound = new Set<string>();
  let inside: number | null = null;   // the indent of the def or class whose body this is
  let depth = 0;   // open brackets: a line that starts inside them goes on the line before
  for (const line of codeOnly(source).split('\n')) {
    const within = depth > 0;
    for (const ch of line) depth = Math.max(0, depth + ('([{'.includes(ch) ? 1 : ')]}'.includes(ch) ? -1 : 0));
    if (within || !line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    if (inside !== null && indent > inside) continue;
    inside = null;
    const text = line.trimStart();
    const def = /^def\s+(\w+)\s*\(/.exec(text);
    if (def && (names as readonly string[]).includes(def[1])) defs.add(def[1]);
    const set = /^(\w+)\s*(?::[^=]*)?=(?!=)/.exec(text);
    if (set && (names as readonly string[]).includes(set[1])) bound.add(set[1]);
    if (/^(?:async\s+)?(?:def|class)\b/.test(text)) inside = indent;
  }
  const found = defs.size ? [...defs] : [...bound];
  if (found.length !== 1) return null;
  return ({ plan: 'planner', control: 'controller', localise: 'localiser' } as const)[found[0] as typeof names[number]];
}

/** The sha256 of the file's UTF-8 bytes: what a spec, a link and the leaderboard name it by. */
export async function codeSha256(source: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
