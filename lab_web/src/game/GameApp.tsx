// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Drive's addresses. `?view=play` chooses a world; these open one:
 *
 *   ?view=play&game=free&world=depot|proving[&activity=<challenge>[&level=<race>]]
 *   ?view=play&game=free#level=v1.…                 a world from the editor
 *   ?view=play&game=fetch_rush&seed=1[&mode=full]   deliver two things, or three
 *   ?view=play&game=fetch_colour&colour=red         fetch a coloured rod
 *   ?view=play&game=rush_hour                       dodge the forklifts
 *   …&race=nav2                                     beside a recorded run of COCO's ROS 2 software
 *
 * Until V9 each of these was a game with its own screen; they are challenges inside the two worlds now, and every
 * address still opens the same thing (src/landing.ts sends on the ones that have moved).
 */
import { useCallback, useEffect, useState } from 'react';
import { RodChoice } from '../drive/Round';
import { askToStart } from '../drive/start';
import { Worlds } from '../drive/Worlds';
import { levelFromHash, type EditorLevel } from '../editor/level_link';
import { isBool, readPref, writePref } from '../prefs';
import { navigate } from '../ui/navigation';
import { ACTIVITY_IDS, type ActivityId } from './activities';
import { FETCH_COLOUR_RULES, colourFromQuery, colourHref } from './fetch_colour';
import { PlayGame } from './PlayGame';
import { chosenPlanner, type PlayPlanner } from './planners';
import { FETCH_COLOURS, FETCH_RUSH_SHIFTS, fetchRushMode, type FetchRushMode } from './rules_view';
import type { FetchColourId, GameKind, WorldId } from './session';
import { ghostForColour, loadGhostIndex } from './stack_ghost';
import { pickTier } from './tier';
import type { Tier } from './world/build3d';

const BASE = import.meta.env.BASE_URL;
const query = () => new URLSearchParams(window.location.search);
/** The challenge in the address. The address follows the challenge (PlayGame), so a new start reads it again. */
const askedActivity = (): ActivityId | null => { const id = query().get('activity') as ActivityId; return ACTIVITY_IDS.includes(id) ? id : null; };

export function GameApp() {
  const q = query(), game = q.get('game'), race = q.get('race') === 'nav2', planner: PlayPlanner = race ? 'astar' : chosenPlanner(q.get('planner'));
  switch (game) {
    case 'rush_hour': return <Run game={game} world="depot" seed={1} planner={planner} />;
    case 'fetch_colour': {
      const colour = colourFromQuery(q);
      return colour ? <Run game={game} world="depot_colours" seed={1} race={race} planner={planner} colour={colour} /> : <Rods planner={planner} race={race} />;
    }
    case 'fetch_rush': {
      // the rounds on file; another number opens the first
      const asked = Number.parseInt(q.get('seed') ?? '1', 10);
      return <Run game={game} world="depot" seed={FETCH_RUSH_SHIFTS.includes(asked) ? asked : FETCH_RUSH_SHIFTS[0]} mode={fetchRushMode(q.get('mode'))} race={race} planner={planner} />;
    }
    case 'free': {
      if (/(?:^#|&)level=/.test(window.location.hash)) return <EditorLevelRun />;
      return <Run game={game} world={q.get('world') === 'proving' ? 'proving' : 'depot'} seed={Math.max(1, Math.min(999, Number.parseInt(q.get('seed') ?? '1', 10) || 1))} planner={planner} />;
    }
    default: return <Worlds />;
  }
}

/** Which rod COCO is to fetch. In a race, only those whose recorded run got everywhere. */
function Rods({ planner, race }: { planner: PlayPlanner; race: boolean }) {
  const [of, setOf] = useState<FetchColourId[]>(race ? [] : FETCH_COLOURS.map((c) => c.id));
  useEffect(() => { document.title = 'Fetch a coloured rod · COCO Lab'; if (race) void loadGhostIndex().then((index) => setOf(FETCH_COLOURS.map((c) => c.id).filter((c) => ghostForColour(index, FETCH_COLOUR_RULES, c)))); }, [race]);
  return <RodChoice of={of} race={race} onPick={(c) => { askToStart(); navigate(`${colourHref(BASE, c, planner)}${race ? '&race=nav2' : ''}`); }} />;
}

/** R5.5: decode the #level= link, then drive in that world */
function EditorLevelRun() {
  // what the decoder says (or an empty message) helps nobody: the page says one fixed thing (v8.0.1)
  const [level, setLevel] = useState<EditorLevel | null>(null), [error, setError] = useState(false);
  useEffect(() => { levelFromHash(window.location.hash).then((l) => (l ? setLevel(l) : setError(true)), () => setError(true)); }, []);
  if (error) return <main className="dr"><section className="dr-lost" role="alert" data-testid="r5-level-error"><h1>This world did not open</h1><p>The link is incomplete, or it was changed. Copy all of it and try again.</p>
    <nav><a className="cl-btn" href={`${BASE}?view=workbench&tab=editor`}>Open the world editor</a><a className="cl-link" href={`${BASE}?view=play`}>Choose another world</a></nav></section></main>;
  if (!level) return <main className="dr"><section className="dr-lost"><p role="status">Opening your world</p></section></main>;
  return <Run game="free" world="depot" seed={1} planner="astar" custom={level} />;
}

function Run({ game, world, seed, mode = 'phone', race = false, planner: asked, colour, custom }: { game: GameKind; world: WorldId; seed: number; mode?: FetchRushMode; race?: boolean; planner: PlayPlanner; colour?: FetchColourId; custom?: EditorLevel }) {
  const drive = game === 'free';
  const [activity, setActivity] = useState(() => (drive ? askedActivity() : null)), [level, setLevel] = useState(() => query().get('level'));
  const [paused, setPaused] = useState(false), [restartKey, setRestartKey] = useState(0);
  const [tier, setTier] = useState<Tier>(() => pickTier()), [planner, setPlanner] = useState(asked);
  const [hasDriven] = useState(() => readPref('tutorial', false, isBool)), onDriven = useCallback(() => { writePref('tutorial', true); }, []);
  // QA 2026-12-12: &live=1 opens the page that connects as the drive starts
  const [connectFirst, setConnectFirst] = useState(() => drive && query().get('live') === '1');
  useEffect(() => { document.documentElement.classList.add('playing-coco'); return () => document.documentElement.classList.remove('playing-coco'); }, []);
  /** a new start begins by itself: asking for it was the tap */
  const again = () => { askToStart(); setConnectFirst(false); if (drive) { setActivity(askedActivity()); setLevel(query().get('level')); } setPaused(false); setRestartKey((k) => k + 1); };
  return <PlayGame key={`${restartKey}-${tier}`} world={world} game={game} seed={seed} mode={mode} tier={tier} paused={paused} onPause={() => setPaused((x) => !x)} onPaused={setPaused} connectFirst={connectFirst} custom={custom}
    onTier={(t) => { writePref('quality', t); setTier(t); again(); }}
    onPlanner={(id) => { writePref('planner', id); setPlanner(id); const u = new URL(window.location.href); u.searchParams.delete('planner'); window.history.replaceState(window.history.state, '', u); again(); }}
    onRetry={again} restartKey={restartKey} showPerf={query().has('perf')} hasDriven={hasDriven} onDriven={onDriven} race={race} planner={planner} colour={colour} activity={activity} level={level}
    onRecommended={(to) => { writePref('quality', to.quality); writePref('phone120', to.phone120); setTier(to.quality); again(); }} />;
}
