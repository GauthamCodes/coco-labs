// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Learn as one book. Fourteen chapters in the order a robot needs them: move, sense, know where it is, get
 * somewhere, do a job, and find out what went wrong. This list is what the contents page shows, what each page has in
 * its margin, and where every older link lands: the course's lessons and modules (&lesson=, &module=, &step=), the
 * Concepts playgrounds (?view=concepts&topic=) and the algorithms path (?view=algorithms&step=).
 */

/** One part of a page. `steps`: the tabs a lesson used to have, whose links land here. */
export interface Part { id: string; title: string; steps?: readonly string[] }
export interface Chapter {
  /** in the address: ?view=learn&lesson=<id>. Where the course has a lesson for this chapter, it is that lesson's own id. */
  id: string;
  title: string;
  /** what robot people call it */
  names: string;
  /** what the contents page says about it */
  line: string;
  parts: readonly Part[];
  /** what runs on its page, when that is not only the browser model: the header's label says it */
  shows?: 'recorded' | 'both';
  /** its lesson in the course (generated/course.json), which keeps the reader's progress */
  lesson?: string;
  /** the course's modules and the playgrounds that this chapter holds now */
  modules?: readonly string[];
  topics?: Readonly<Record<string, string>>;
  /** a step of the old algorithms path */
  path?: string;
  /** an old puzzle (?view=play&c=), and the part it is now */
  puzzle?: readonly [id: string, part: string];
  /** what the reader can write in Python: lessons of the course */
  write?: readonly string[];
}

const steps = { ask: ['predict'], watch: ['observe'], why: ['explain'], do: ['try', 'check'], ros2: ['ros2'] } as const;

export const CHAPTERS = [
  { id: 'two-wheels', title: 'Steering without a steering wheel', names: 'Wheel speeds and odometry',
    line: 'COCO’s wheels can’t swivel. It steers by turning them at different speeds.',
    topics: { motion: 'watch' },
    parts: [{ id: 'question', title: 'The question' }, { id: 'watch', title: 'Drive it yourself' }, { id: 'park', title: 'Park on the mark' }, { id: 'why', title: 'Why counting wheel turns is not enough' }, { id: 'ros2', title: 'In ROS 2' }] },
  { id: 'laser', title: 'Seeing with a laser', names: 'LiDAR',
    line: 'Ten times a second, COCO gets a row of distances. What does that tell it?',
    topics: { sensing: 'watch' },
    parts: [{ id: 'question', title: 'The question' }, { id: 'watch', title: 'Look around the room' }, { id: 'why', title: 'What COCO gets' }, { id: 'ros2', title: 'In ROS 2' }] },
  { id: 'chicken-and-egg', shows: 'both', title: 'Drawing a map while driving', names: 'SLAM',
    line: 'To draw a map you must know where you are. To know that, you need a map.',
    lesson: 'chicken-and-egg', modules: ['build-a-map'], topics: { maps: 'why', exploration: 'explore' }, write: ['log-odds'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'One drive, drawn twice', steps: steps.watch }, { id: 'why', title: 'How sure is a wall', steps: steps.why }, { id: 'explore', title: 'Map a room yourself', steps: steps.do }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'drift-and-kidnap', title: 'Where am I?', names: 'Particle filter (AMCL)',
    line: 'COCO keeps hundreds of guesses about where it is, and its laser decides between them.',
    lesson: 'drift-and-kidnap', modules: ['where-am-i'], topics: { localisation: 'why' }, path: 'localiser', write: ['resampling'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Carry COCO away', steps: steps.watch }, { id: 'why', title: 'How a guess is judged', steps: steps.why }, { id: 'find', title: 'Find COCO yourself', steps: steps.do }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'astar-vs-dijkstra', shows: 'both', title: 'Two ways to find a path', names: 'A* against Dijkstra',
    line: 'One search looks everywhere, the other makes a guess. Which finds the cheaper path?',
    lesson: 'astar-vs-dijkstra', modules: ['find-a-path'], topics: { planning: 'draw' }, path: 'planner', puzzle: ['next-node', 'hand'], write: ['write-the-heuristic', 'implement-dijkstra', 'benchmark-a-planner'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Watch both', steps: steps.watch }, { id: 'why', title: 'Why A* checks less', steps: steps.why }, { id: 'hand', title: 'Be A* yourself' }, { id: 'bolder', title: 'Make the guess bolder', steps: steps.do }, { id: 'draw', title: 'Draw your own walls' }, { id: 'ros2', title: 'Both are in real robot software', steps: steps.ros2 }] },
  { id: 'why-paths-keep-distance', title: 'Keeping away from walls', names: 'The costmap',
    line: 'The shortest way round a corner touches the corner. So squares near a wall cost extra.',
    lesson: 'why-paths-keep-distance', modules: ['costmaps'], path: 'parameter', puzzle: ['beat-the-planner', 'mud'], write: ['write-inflation'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Give the walls a soft edge', steps: steps.watch }, { id: 'why', title: 'What a square costs', steps: steps.why }, { id: 'tune', title: 'Find the right edge', steps: steps.do }, { id: 'mud', title: 'Not only walls' }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'what-controllers-optimise', shows: 'both', title: 'Following a path', names: 'Pure pursuit, DWA and MPPI',
    line: 'A path is a line on a map. Something has to turn it into wheel speeds.',
    lesson: 'what-controllers-optimise', modules: ['follow-a-path'], topics: { control: 'dwa' }, path: 'controller', write: ['choose-lookahead', 'goal-tolerance'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'aim', title: 'Aim at a point', steps: steps.do }, { id: 'dwa', title: 'Or try many moves', steps: steps.why }, { id: 'watch', title: 'Round the end of a wall', steps: steps.watch }, { id: 'pid', title: 'Holding one position' }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'replan-or-repair', shows: 'both', title: 'When the way is blocked', names: 'Planning again: A* or D* Lite',
    line: 'Someone puts a pallet on the path. Start the search again, or repair the old one?',
    lesson: 'replan-or-repair', modules: ['world-changes'], write: ['keep-out'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'A person stops in the way', steps: steps.watch }, { id: 'why', title: 'Why a repair can cost more', steps: steps.why }, { id: 'block', title: 'Block the path yourself', steps: steps.do }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'stop-wins', title: 'Things that move', names: 'Giving way, and STOP',
    line: 'Forklifts don’t wait for COCO’s plan. Who decides what its wheels do?',
    lesson: 'stop-wins', modules: ['moving-things'], topics: { dynamic: 'watch' },
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Meet a forklift', steps: steps.watch }, { id: 'why', title: 'Who may turn the wheels', steps: steps.why }, { id: 'touch', title: 'Find the first contact', steps: steps.do }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'which-bay-first', title: 'Where to look first', names: 'Search when you can miss things',
    line: '“Fetch the red one.” COCO knows four places it could be, and has to start somewhere.',
    lesson: 'which-bay-first', modules: ['where-to-look'], puzzle: ['search-the-bays', 'watch'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Choose the order', steps: [...steps.watch, ...steps.do] }, { id: 'why', title: 'What a miss tells COCO', steps: steps.why }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'grasping', title: 'Picking things up', names: 'Two fingers and a magnet',
    line: 'The arm can lift a can, but only if COCO stops within a few millimetres of the right place.',
    topics: { grasping: 'watch' },
    parts: [{ id: 'question', title: 'The question' }, { id: 'watch', title: 'Try four objects' }, { id: 'why', title: 'Why it has to be so precise' }, { id: 'ros2', title: 'In ROS 2' }] },
  { id: 'fleet', title: 'Two robots, one aisle', names: 'Planning for a fleet',
    line: 'Each robot has a perfect plan. They meet nose to nose, and nobody moves.',
    topics: { multirobot: 'watch' },
    parts: [{ id: 'question', title: 'The question' }, { id: 'watch', title: 'Plan alone, or together' }, { id: 'why', title: 'A plan needs times' }, { id: 'ros2', title: 'In ROS 2' }] },
  { id: 'read-a-recording', shows: 'both', title: 'Finding out what went wrong', names: 'Reading a recording',
    line: 'The error comes at the end. What caused it happened earlier.',
    lesson: 'read-a-recording', modules: ['why-did-it-fail'], puzzle: ['case-file-detective', 'cases'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Find the moment', steps: [...steps.watch, ...steps.do] }, { id: 'why', title: 'Run 15', steps: steps.why }, { id: 'cases', title: 'Lost four times' }, { id: 'ros2', title: 'In ROS 2', steps: steps.ros2 }] },
  { id: 'topics-and-frames', shows: 'recorded', title: 'How robot programs talk', names: 'ROS 2: topics, messages and frames',
    line: 'Everything in this book, as the programs that do it on a robot.',
    lesson: 'topics-and-frames', modules: ['browser-to-ros2'], topics: { ros2: 'watch' }, write: ['export-a-node'],
    parts: [{ id: 'question', title: 'The question', steps: steps.ask }, { id: 'watch', title: 'Follow one scan', steps: steps.watch }, { id: 'why', title: 'Where is “one metre ahead”?', steps: steps.why }, { id: 'again', title: 'One more question', steps: steps.do }, { id: 'ros2', title: 'Run it yourself', steps: steps.ros2 }] },
] as const satisfies readonly Chapter[];
export type ChapterId = typeof CHAPTERS[number]['id'];

/** What the reader can write in Python: a page with an editor each, which the course's own checks grade. */
export const WRITE: Readonly<Record<string, { title: string; line: string }>> = {
  'write-the-heuristic': { title: 'Your own guess for A*', line: 'A few lines that let it check fewer squares and still find the cheapest path.' },
  'implement-dijkstra': { title: 'Dijkstra’s algorithm', line: 'The whole search: a queue, the cheapest cost so far, and the way back.' },
  'benchmark-a-planner': { title: 'A planner of your own', line: 'Write one, and try it on trips it has never seen.' },
  'write-inflation': { title: 'What a square near a wall costs', line: 'The formula Nav2 uses, to the last digit.' },
  'keep-out': { title: 'A zone COCO must not enter', line: 'Nothing stands there, so the laser cannot see it. Your code has to know.' },
  'choose-lookahead': { title: 'How far ahead to aim', line: 'Aim too far ahead, and COCO cuts the corner into the wall.' },
  'goal-tolerance': { title: 'Has COCO arrived?', line: 'Close enough, and facing the right way.' },
  resampling: { title: 'Copy the good guesses', line: 'Turn guesses with weights into guesses that all count the same.' },
  'log-odds': { title: 'Is this square a wall?', line: 'Add up what each beam says, without ever being too sure.' },
  'export-a-node': { title: 'Your planner as a ROS 2 program', line: 'The same file, running where a robot’s planner runs.' },
};

const all: readonly Chapter[] = CHAPTERS;
export const chapterOf = (id: string | null): Chapter | undefined => all.find((c) => c.id === id);
export const numberOf = (id: string) => all.findIndex((c) => c.id === id) + 1;
/** The chapter whose exercise in Python this is. */
export const chapterWriting = (lesson: string | null): Chapter | undefined => all.find((c) => lesson !== null && c.write?.includes(lesson));

/** The part of a page that an address asks for: its own #part, or an old link's &step=. */
export function partAsked(chapter: Chapter, search: string, hash: string): string | null {
  const step = new URLSearchParams(search).get('step') ?? '';
  return (chapter.parts.find((p) => hash === `#${p.id}`) ?? chapter.parts.find((p) => p.steps?.includes(step)))?.id ?? null;
}

/** The missions (M2.8) and the guided tours (M5.7) that this book took over, where a chapter has another name for it: the chapter, and the part that tells it. */
const TOLD: Readonly<Record<string, readonly [ChapterId, string?]>> = {
  'where-it-is': ['drift-and-kidnap'], 'avoid-things': ['what-controllers-optimise'], 'story-44mm': ['why-paths-keep-distance', 'ros2'], 'story-astar': ['astar-vs-dijkstra', 'why'], 'story-dstar': ['replan-or-repair', 'why'],
  'story-hairpin': ['what-controllers-optimise', 'watch'], 'story-run15': ['read-a-recording', 'why'],
};
/** The chapter of a mission or a tour; without a name, or with one that never was, the contents page. */
export function toldIn(id: string): string {
  const [chapter, part] = Object.hasOwn(TOLD, id) ? TOLD[id] : [all.find((c) => c.modules?.includes(id))?.id];
  return chapter ? `?view=learn&lesson=${chapter}${part ? `#${part}` : ''}` : '?view=learn';
}

/** Where an address from before this book goes, as a query and a part; null: it is not one. A playground's own settings (&setup=) go with it. */
export function moved(q: URLSearchParams): string | null {
  const to = (c: Chapter | undefined, part?: string) => {
    if (!c) return '?view=learn';
    const setup = q.get('setup');
    return `?view=learn&lesson=${c.id}${setup ? `&${new URLSearchParams({ setup })}` : ''}${part ? `#${part}` : ''}`;
  };
  switch (q.get('view')) {
    // the playground of controllers was one with three ways to steer; each has its own part here
    case 'concepts': { const topic = q.get('topic') ?? '', c = all.find((x) => x.topics && Object.hasOwn(x.topics, topic)), mode = topic === 'control' ? /"mode":"(rpp|pid)"/.exec(q.get('setup') ?? '')?.[1] : undefined; return to(c, mode ? { rpp: 'aim', pid: 'pid' }[mode] : c?.topics?.[topic]); }
    case 'arena':   // the case file detective was played there: &play=case-file-detective&pl=<level>
    case 'play': {   // with the level, and the answer that somebody sent along (Sent.tsx)
      const [name, level] = q.get('view') === 'arena' ? ['play', 'pl'] : ['c', 'l'], c = all.find((x) => x.puzzle && x.puzzle[0] === q.get(name));
      if (!c) return null;
      const keep = new URLSearchParams([['c', q.get(name)!], ...['l', 's', 'z'].flatMap((k): [string, string][] => { const v = q.get(k === 'l' ? level : k); return v === null ? [] : [[k, v]]; })]);
      return `?view=learn&lesson=${c.id}&${keep}#${c.puzzle![1]}`;
    }
    case 'algorithms': { const step = q.get('step'); return to(all.find((c) => step && c.path === step)); }
    case 'compare': return q.has('tour') ? toldIn(q.get('tour')!) : null;
    case 'learn': { if (q.has('mission') || q.has('tour')) return toldIn(q.get('mission') ?? q.get('tour')!); const module = q.get('module'); return module && !q.has('lesson') ? to(all.find((c) => c.modules?.includes(module))) : null; }
    default: return null;
  }
}
