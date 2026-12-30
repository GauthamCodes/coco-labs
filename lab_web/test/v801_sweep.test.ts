// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, beyond the order's table: eight checkers held the pages that nobody had looked at against something that is not our own code (docs/v8.0.1/STUDENTS.md, "The
 * rest of the site"). Each sentence that was wrong is held here to what shows that it is right now.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addDoor, addGoal, addSolid, addWall, asLevel, doorRect, History, MAX_GOALS, MAX_PIECES, move, newLevel, pieceRect, remove, rotate, toSpec, type Door, type Level } from '../src/editor/model';
import { decodeLevel, encodeLevel } from '../src/editor/level_link';
import { wrongInWords } from '../src/editor/words';
import { SAFARI } from '../src/live/labels';
import { kept } from '../src/workbench/Benchmarks';
import { notDrawn, SETS } from '../src/workbench/sets';
import { ACTIVITY_INFO, ghostAt, movedWords, pointTo, setupActivity, startActivity, stepActivity, type ActivitySetup, type Lidar, type RaceLevel, type Sample } from '../src/game/activities';
import { resultMore, resultWords } from '../src/drive/Challenges';
import { floorHit, surfaces } from '../src/game/world/day';
import { stoppedByRamp } from '../src/game/world/ramps';
import { describe as describeWorld } from '../src/game/world/describe';

const LEVELS = JSON.parse(readFileSync('play/levels.json', 'utf-8')).challenges['race-the-ghost'].levels as RaceLevel[];
const REPO = join(process.cwd(), '..'), read = (file: string) => readFileSync(join(REPO, file), 'utf-8'), page = (file: string) => read(`lab_web/src/${file}`).replace(/<[^>]+>/g, '');

describe('what the pages say about ROS 2', () => {
  it('Safari lets no website reach the reader’s own computer: said wherever one does', () => {
    expect(SAFARI).toMatch(/Safari never.*Chrome, Edge or Firefox/);
    for (const [file, times] of [['shell/RunRealRos2.tsx', 1], ['drive/Connect.tsx', 1], ['live/InsideRos2.tsx', 1], ['live/OwnRobot.tsx', 3]] as const) {
      const s = read(`lab_web/src/${file}`), asks = s.split('\n').filter((l) => /(asks whether|ask whether|ask if) this site may reach|allowed to reach this computer/.test(l));
      expect([file, asks.length, asks.every((l) => l.includes('{SAFARI}'))]).toEqual([file, times, true]);
    }
    expect(read('docs/guide/docker-live.md')).toMatch(/Safari never lets a website do that/);
  });
  it('the switch before the wheels is an agreement between COCO’s programs', () => {
    expect(page('lesson/Moving.tsx')).toContain('none of COCO’s other programs sends anything to the wheels. ROS 2 itself does not enforce that.');
    // (it happened: a client of the bridge became a second one)
    expect(read('docker/coco-ros2/foxglove_bridge.yaml')).toMatch(/second\s+(#\s*)?wheel publisher/);
  });
  it('frames: every part has one, the wheels’ is called base_footprint, and the laser has its own place', () => {
    const talk = page('lesson/Talk.tsx'), urdf = read('gazebo_models/urdf/coco_robo2.xacro');
    expect(new Set([...urdf.matchAll(/<link name="([^"]+)"/g)].map((m) => m[1])).size).toBeGreaterThan(10);
    expect(talk).toContain('Every part of a robot has one, and three of them say where the robot is.');
    expect(read('gazebo_models/urdf/coco_controllers.yaml')).toMatch(/base_frame_id:\s*"?base_footprint/);
    expect(talk).toMatch(/COCO’s own file calls it base_footprint/);
    const { mount } = JSON.parse(read('lab_web/src/lesson/data/one_scan.json')).scan as { mount: [number, number] };
    expect(talk).toContain(`The laser sits ${Math.round(100 * Math.hypot(...mount))} centimetres from there`);
  });
  it('a zone that is closed is closed: Nav2 writes the cost of a wall there', () => {
    expect(page('lesson/Blocked.tsx')).toContain('to it, a zone is as closed as a wall.');
    expect(page('lesson/write_pages.tsx')).toContain('Then every planner keeps out of them');
  });
  it('the map: slam_toolbox counts, only the browser adds and takes away; and AMCL draws lots', () => {
    const w = page('lesson/write_pages.tsx');
    expect(read('gazebo_models/launch/slam.launch.py')).toContain('slam_toolbox');
    expect(w).toContain('These are the numbers of COCO’s map in the browser. In ROS 2, COCO draws its map with slam_toolbox, which counts instead');
    expect(w).toContain('it draws lots for every copy, and it changes how many guesses there are');
    const amcl = read('gazebo_models/config/nav2_params.yaml'); expect([/min_particles: (\d+)/.exec(amcl)![1], /max_particles: (\d+)/.exec(amcl)![1]]).toEqual(['500', '2000']);
  });
  it('a node is no program', () => { expect(read('lab_web/course/glossary.yaml')).toMatch(/term: "Node".*one program can hold several/); });
});

describe('the world editor', () => {
  const depot = { robot: { radius: 0.22 }, arena: { resolution: 0.1 } }, room = () => addDoor(addWall(newLevel(), [2, 4], [8, 4])!, [5, 4])!;
  it('a wall is drawn as long as it is: half a metre between two ends is half a metre on the plan', () => {
    const l = addWall(addWall(newLevel(), [2, 3], [5, 3])!, [5.5, 3], [8, 3])!, [a, b] = l.pieces.map((p) => pieceRect(p)!);
    expect([a[0], a[2], b[0], b[2]]).toEqual([2, 5, 5.5, 8]);
    expect([a[1], a[3]]).toEqual([expect.closeTo(2.925, 9), expect.closeTo(3.075, 9)]);   // across it is 15 cm thick
    const v = addWall(newLevel(), [3, 2], [3, 5])!.pieces[0]; expect(pieceRect(v)!.map((x) => +x.toFixed(3))).toEqual([2.925, 2, 3.075, 5]);
  });
  it('a door has a place of its own to be pressed, in the wall it is in', () => {
    const l = room(), [wall, door] = l.pieces;
    expect(doorRect(l.pieces, door as Door)!.map((x) => +x.toFixed(3))).toEqual([4.4, 3.925, 5.6, 4.075]);
    expect(pieceRect(door)).toBeNull();
    expect(remove(l, door.id).pieces).toEqual([wall]);
  });
  it('a door neither moves nor turns by itself, and trying leaves nothing to undo', () => {
    const l = room(), h = new History(l);
    expect(h.push(move(l, 'door_2', 1, 0))).toBe(false); expect(h.push(rotate(l, 'door_2'))).toBe(false); expect(h.canUndo).toBe(false);
    expect(h.push(move(l, 'nobody', 1, 0))).toBe(false);
    expect(h.push(move(l, 'wall_1', 1, 0))).toBe(true);
  });
  it('turned twice, a wall is where it was, whatever its length', () => {
    for (let n = 1; n <= 12; n++) for (const [x, y] of [[2, 3], [2.5, 3], [2, 4.5]]) for (const b of [[x + n / 2, y], [x, y + n / 2]] as [number, number][]) {
      const l = addWall({ ...newLevel(), w: 20, h: 20 }, [x, y], b)!, once = rotate(l, 'wall_1'), p = once.pieces[0] as { from: number[]; to: number[] };
      expect(Math.abs(p.to[0] - p.from[0]) + Math.abs(p.to[1] - p.from[1])).toBeCloseTo(n / 2, 9);
      expect(rotate(once, 'wall_1').pieces).toEqual(l.pieces);
      // and about its middle, to half a step
      const mid = (q: { from: number[]; to: number[] }) => [(q.from[0] + q.to[0]) / 2, (q.from[1] + q.to[1]) / 2], [m, was] = [mid(p), mid(l.pieces[0] as { from: number[]; to: number[] })];
      expect(Math.max(Math.abs(m[0] - was[0]), Math.abs(m[1] - was[1]))).toBeLessThanOrEqual(.25 + 1e-9);
    }
  });
  it('a long name is cut, and takes nothing else with it: older links open again', async () => {
    const l: Level = { ...addGoal(room(), [9, 7])!, title: 'x'.repeat(93) }, back = asLevel((await decodeLevel(await encodeLevel({ spec: { ...toSpec(l, depot), title: 'x' }, goals: l.goals, editor: l }))).editor)!;
    expect([back.title.length, back.pieces.length, back.goals.length]).toEqual([80, 2, 1]);
    expect(read('lab_web/src/editor/WorldEditor.tsx')).toMatch(/data-testid="r5-title" maxLength=\{MAX_TITLE\}/);
  });
  it('a floor takes no more than its link can hold', () => {
    let l: Level = newLevel(); for (let k = 0; k < MAX_GOALS; k++) l = addGoal(l, [2 + (k % 8), 2]);
    expect([l.goals.length, asLevel(l) !== null, addGoal(l, [3, 3]) === l]).toEqual([50, true, true]);
    for (let k = 0; k < MAX_PIECES; k++) l = addSolid(l, 'box', [2 + (k % 8), 5]);
    expect([l.pieces.length, asLevel(l) !== null, addSolid(l, 'box', [3, 3]) === l, addWall(l, [2, 2], [4, 2])]).toEqual([400, true, true, null]);
  });
  it('what is wrong with a goal is said as it is', () => {
    const l = addGoal(addGoal(newLevel(), [10.5, 7.5])!, [6, 5])!;
    expect(wrongInWords(l, ['goal 1 (10.5, 7.5) is outside the map'])).toBe('Goal 1 is not on the floor.');
    expect(wrongInWords(l, ['goal 2 (6.0, 5.0) lies inside or too close to something: COCO fits 0.7 m from it at the nearest, and arrives within 0.12 m'])).toBe('Goal 2 is in something, or too close to it. Move it.');
    expect(wrongInWords(l, ['goal 2 (6.0, 5.0) is not reachable from the start: no path wide enough for COCO\'s 0.22 m radius'])).toBe('COCO can’t get to goal 2. No way there is wide enough.');
    expect(wrongInWords(l, ['goal 1 (1, 1) is outside the map', 'goal 2 (2, 2) is outside the map'])).toBe('Goals 1 and 2 are not on the floor.');
    // the reader's own words
    const py = read('coco_lab/coco_lab/level_check.py'); for (const w of ['is outside the map', 'lies inside or too close to something', 'is not reachable from the start']) expect(py).toContain(w);
  });
  it('a link that is damaged is told, not taken for an empty room', () => {
    const page = read('lab_web/src/editor/WorldEditor.tsx');
    expect(page).toContain("const LOST = 'The drawing in this link did not open. The link is incomplete, or it was changed. Copy all of it and try again.';");
    expect(page).toMatch(/else if \(.*test\(window\.location\.hash\)\) setHint\(LOST\)/);
  });
  it('the packages call the page and its button what they are called', () => {
    const studio = read('lab_web/src/studio/StudioTab.tsx'); expect(studio).toContain('Get it as a ROS 2 package');
    for (const f of ['level_package/README.md.tmpl', 'level_package/launch.py.tmpl', 'ros2_package/README.md.tmpl', 'ros2_export.py']) { const t = read(`coco_lab/coco_lab/${f}`); expect([f, /Export as ROS 2 package|Studio export|Lab's Studio/.test(t)]).toEqual([f, false]); }
  });
});

describe('driving', () => {
  const look = (id: string) => describeWorld(JSON.parse(read(`worlds/${id}.json`)));
  const click = (id: string, eye: readonly [number, number, number], at: readonly [number, number, number]) => { const d = at.map((v, k) => v - eye[k]) as [number, number, number]; return floorHit(surfaces(look(id)), eye, d)?.slice(0, 2).map((v) => +v.toFixed(3)) ?? null; };
  it('a click lands where one clicks: on the raised floor, on its ramp, on the floor below it and behind it', () => {
    const eye = [36.84, 27.97, 1.46] as const, top = .649839392466;                                  // behind COCO at (38, 28), up there
    expect(click('coco_depot_v1', eye, [40.69, 28.08, top])).toEqual([40.69, 28.08]);               // (cut with the floor it was (43.78, 28.18), three metres on)
    expect(click('coco_depot_v1', [30, 27.85, 1.5], [35, 27.85, top / 2])).toEqual([35, 27.85]);    // half way up the ramp
    expect(click('coco_depot_v1', [30, 20, 3], [32, 21, 0])).toEqual([32, 21]);                      // the floor, with nothing in between
    expect(click('coco_depot_v1', [44, 20, 1], [44, 24, .3])).toEqual([44, 24]);                     // the side of the raised floor: its edge
    expect(floorHit(surfaces(look('coco_depot_v1')), [30, 20, 1], [1, 0, .2])).toBeNull();                   // the sky
    // over the raised floor to the floor behind it: the line passes above, and nothing is in the way
    expect(click('coco_depot_v1', [42, 26, 9], [42, 20, 0])).toEqual([42, 20]);
  });
  it('a goal that had to be moved: right beside, or how far', () => {
    expect([.0, .15, .4, .5].map(movedWords)).toEqual(['Goal set. Press Go.', 'Goal set. Press Go.', ...Array(2).fill('COCO has no room just there, so the goal is right beside it. Press Go.')]);
    expect(movedWords(1.68)).toBe('COCO has no room there. The nearest place that has is 1.7 metres away. Press Go.');
  });
  it('the ramps of the browser’s Proving Ground stop COCO, and that is said before and when it happens', () => {
    const flat = JSON.parse(read('worlds/coco_arena_v1.json')) as { ramps: { foot_x: number; run: number; platform_length: number; width: number; centres_y: number[] }; world_to_map: [number, number]; elevation?: unknown };
    expect(flat.elevation).toBeUndefined();                                                          // (this world has no heights: the model cannot drive up)
    const { foot_x, run, platform_length, width, centres_y } = flat.ramps, x0 = foot_x + flat.world_to_map[0], x1 = x0 + 2 * run + platform_length;
    // (COCO is 22 cm from its middle to its side; the laser, 21 cm up, meets a ramp further in than its foot)
    const at = (x: number, y: number) => stoppedByRamp(x, y, .22), top = (x0 + x1) / 2;
    for (const y of centres_y) expect([at(top, y), at(top, y + width / 2 + .22), at(x0 - .22, y), at(x1 + .22, y), at(top, y + width / 2 + .3)]).toEqual([true, true, false, false, false]);
    expect(read('lab_web/src/drive/Worlds.tsx')).toContain('Tight corners, and ramps that stop COCO like walls');
    expect(read('lab_web/src/pages/AllPages.tsx')).toContain('Its ramps stop COCO like walls, but COCO can drive up the one in the Depot.');
    expect(JSON.parse(read('worlds/coco_depot_v1.json')).elevation.map((e: { kind: string }) => e.kind)).toEqual(['wedge', 'platform']);   // (and the Depot's can be driven)
  });
  it('and on the Proving Ground’s ramps, in the frame of its map', () => { expect(click('coco_arena_v1', [1, 2, 1.6], [5.4, 2.2, .649839])).toEqual([5.4, 2.2]); });
});

describe('the leaderboard and its sets of routes', () => {
  const set = (id: string) => JSON.parse(read(`coco_lab/coco_lab/benchmarks/${id}.v1.json`)) as { held_out: { n: number }; scenarios: Record<string, unknown>[] };
  it('“The whole job” has the same round three times, and nothing is kept back', () => {
    const { scenarios, held_out } = set('task-fetch-10'), two = scenarios.filter((s) => s.game === 'fetch_rush'), rounds = JSON.parse(read('coco_lab/coco_lab/levels/coco_depot_v1.fetch_rush.r5.json')).rounds.phone as Record<string, Record<string, unknown>>;
    const plain = Object.values(rounds).map(({ reference: _, ...r }) => JSON.stringify(r)), most = Math.max(...plain.map((p) => plain.filter((q) => q === p).length));
    expect([scenarios.length, new Set(plain).size, most, two.length]).toEqual([10, 4, 3, 6]);
    expect(SETS['task-fetch-10'].says).toContain('Three of the six are the same round, so there are eight different ones.');
    expect(kept(held_out.n, false)).toBe('Nothing: these are all there are.');
  });
  it('what is kept back is said as it is', () => {
    expect(kept(20, true)).toMatch(/^20 more like these, drawn afresh when somebody sends in a method/);
    expect(kept(set('multi-depot-30').held_out.n, false)).toMatch(/^9 more like these\. They are not in use/);
  });
  it('“Long stretches along walls” promises no passage', () => { expect(`${SETS['ctrl-corridor-30'].name} ${SETS['ctrl-corridor-30'].says}`).not.toMatch(/passage|either side|both sides/); });
  it('the drawing says what it leaves out, for every floor that a set is on', () => {
    expect([notDrawn('coco_arena_v1'), notDrawn('coco_depot_v1')].map((w) => /^The (four ramps|edge of the raised floor and the sides of its ramp) are not drawn/.exec(w)?.[1])).toEqual(['four ramps', 'edge of the raised floor and the sides of its ramp']);
    for (const id of Object.keys(SETS)) { const { world, scenarios } = set(id) as unknown as { world?: string; scenarios: { world?: string }[] }; for (const w of world ? [world] : scenarios.map((x) => x.world!)) expect([id, /^coco_(arena_v1|depot)/.test(w)]).toEqual([id, true]); }
  });
  it('the time on the driving boards is that of the drives that arrived, and it is said', () => {
    const page = read('lab_web/src/workbench/Leaderboard.tsx');
    expect(page).toContain('Time and least room count only the drives that arrived, so a method that arrives on fewer and shorter routes can look quicker.');
    expect(read('tools/r2/leaderboard.py')).toContain("out['time_s'] = _q([r['metrics']['time_s'] for r in ok])");
  });
  it('the guide for sending in a method has the second, secret set', () => {
    const guide = read('leaderboard/CONTRIBUTING.md'); expect(guide).toMatch(/second set is drawn from a secret for every push\*\* \(ADR 0014\)/); expect(guide).not.toMatch(/cannot do better/); expect(guide).toContain('pip install PyYAML==6.0.1');
    expect(read('.github/workflows/leaderboard-results.yml')).toContain('COCO_HELDOUT_SECRET');
  });
  it('the datasheets have Nav2’s two radii apart', () => {
    const sheets = read('docs/bench/v1/depot-nav-100.md'); expect(sheets).toContain('robot radius 0.25 m, inflation radius 0.5 m, cost scaling factor 10'); expect(sheets).not.toMatch(/inflation radius 0\.25/);
  });
});

describe('the games in the two worlds', () => {
  const at = (t: number, x: number, y: number, v = 0, th = 0): Sample => ({ t, pose: [x, y, th], v, w: 0, blocked: false }), nav2 = read('gazebo_models/config/nav2_params.yaml');
  it('waypoints: the straight lines begin where COCO begins, as the metres it drove do', () => {
    const points: [number, number][] = [[24.73, 5], [26, 6], [27, 8], [25, 9], [24, 7]], way = [[23, 6], ...points] as [number, number][];
    let s = startActivity({ id: 'waypoints', points });
    for (const [k, [x, y]] of way.entries()) s = stepActivity(s, at(k, x, y, .5), null, null);
    const straight = way.slice(1).reduce((n, p, k) => n + Math.hypot(p[0] - way[k][0], p[1] - way[k][1]), 0);
    expect(s.done).toBe(true);
    expect(s.result).toMatchObject({ straight_line_m: +straight.toFixed(2), driven_m: +straight.toFixed(2) });   // (this drive was as straight as can be)
    expect(resultMore(s)).toContain(`Straight lines from the start through the middle of each ring would be ${straight.toFixed(2)} m. A ring counts from 30 cm away, so COCO can drive a little less.`);
  });
  it('race: whoever drives exactly as the planner does is just as fast', () => {
    for (const id of ['warm-up', 'into-the-room', 'the-long-way']) {
      const level = LEVELS.find((l) => l.id === id)!, track = level.ghost_track;
      let s = startActivity({ id: 'race', race: level, from: track[0] } as ActivitySetup);
      for (let k = 0; k < 5; k++) s = stepActivity(s, at(k / 10, track[0][0], track[0][1], 0, track[0][2]), null, null);      // it waits at the start
      for (let k = 1; k < track.length && !s.done; k++) {
        s = stepActivity(s, at(.4 + k / 10, track[k][0], track[k][1], .3, track[k][2]), null, null);
        expect(ghostAt(s)).toEqual(track[k]);                                                                                       // side by side all the way
      }
      expect([id, s.done, s.result!.time_s]).toEqual([id, true, s.result!.ghost_time_s]);
      expect(resultWords(s)).toContain('you were just as fast');
    }
  });
  it('“Where is COCO?”: to the centimetre, and the small map keeps it to itself', () => {
    const off = (m: number) => { let s = startActivity({ id: 'lost' }); s = stepActivity(s, at(0, 10, 10), null, null); s = pointTo(s, [10 + m, 10]); return resultWords(s); };
    expect([.04, .05, .12, .3, .994, 3.456].map(off).map((w) => /You were (.*) off/.exec(w)![1])).toEqual(['4 cm', '5 cm', '12 cm', '30 cm', '99 cm', '3.5 m']);
    expect(read('lab_web/src/game/PlayGame.tsx')).toMatch(/marks=\{sensors && !lost \? \{ \.\.\.marks, hits: hits\.current \} : marks\}/);
  });
  it('safety zones: what a zone does by itself, and that there is a fourth rule', () => {
    expect(nav2).toMatch(/FootprintApproach:[\s\S]*?action_type: "approach"[\s\S]*?time_before_collision: 2\.0[\s\S]*?enabled: true/);
    expect(ACTIVITY_INFO.safety.learn).toMatch(/fourth rule.*not drawn.*within 2 seconds/);
    const lidar: Lidar = { angle_min: -.2, angle_max: .2, samples: 41, range_max: 12, mount: [0, 0, 0] }, wall = (d: number) => new Float32Array(41).fill(d), says = (d: number, v: number) => stepActivity(startActivity(setupActivity('safety', { width: 1, height: 1, resolution: 1, origin: [0, 0] }, new Uint8Array(1), [0, 0, 0])), at(0, 0, 0, v), wall(d), lidar).status;
    // one metre ahead at 0.5 m/s: that rule slows COCO already (0.5 · (1 − 0.25) / 0.5 / 2 = 0.375 m/s), so nobody may say "full speed"
    expect(says(1, .5)).toBe('Nothing is in a zone'); expect(says(.5, .5)).toMatch(/^LIMIT zone: by itself it would allow at most 0\.4 m\/s/); expect(says(.35, .5)).toMatch(/^SLOW zone: by itself it would slow COCO from 0\.50 to 0\.15 m\/s/);
  });
  it('parking: whose tolerance is whose', () => {
    const [xy, yaw] = [/xy_goal_tolerance: ([\d.]+)/, /yaw_goal_tolerance: ([\d.]+)/].map((r) => Number(r.exec(nav2)![1]));
    expect(ACTIVITY_INFO.park.learn).toContain(`within ${100 * xy} cm and ${Math.round((yaw * 180) / Math.PI)}°. This challenge asks for 15 cm and 15°.`);
  });
});

describe('Privacy, Licences and the guides', () => {
  const small = page('pages/Small.tsx');
  it('after the clearing nothing is fetched until it is needed', () => {
    // only driving, a page that runs the model, the sandbox and the installed app fetch the copy
    expect(small).toContain('Cleared. A new copy is fetched when you next drive or open a page that runs COCO’s model.'); expect(small).not.toContain('The next page you open begins');
  });
  it('the pictures’ sources are where the page says, and it ships no sounds', () => {
    const src = read('lab_web/src/pages/Small.tsx'), assets = read('docs/v2/ASSETS.md'), media = JSON.stringify(JSON.parse(read('docs/v10/MEDIA.json')));
    expect(src).toMatch(/docs\/v10\/MEDIA\.json`\}><span className="rs-q">Pictures</); expect(src).toMatch(/docs\/v2\/ASSETS\.md`\}><span className="rs-q">3D files, letters and the icon</);
    expect([/\.glb/.test(assets), /\.(avif|webp|jpg)/.test(assets), /\.(avif|webp|jpg)/.test(media)]).toEqual([true, false, true]);
    expect(src).not.toMatch(/sounds/i);
  });
  it('the commands and the buttons in the guides are the ones there are', () => {
    const guide = read('docs/guide/experiments.md');
    expect(guide).toContain('.venv/bin/python -m coco_lab.experiments run spec.json --worlds worlds --out results/'); expect(guide).toContain('.venv/bin/python -m coco_lab.experiments verify results/ --worlds worlds');
    expect(guide).toMatch(/\]\(\.\.\/\.\.\/README\.md#[a-z0-9-]+\)/);
    expect(read('docs/guide/researcher.md')).toContain('Press **Run the experiment**.'); expect(read('lab_web/src/workbench/Experiments.tsx')).toContain("'Run the experiment'");
    expect(read('docs/guide/first-visit.md').replace(/\s+/g, ' ')).toContain('COCO stands still until you press **R**, or hold that button for a moment.');
  });
  it('every package that goes into the site has its licence text there, and its name on the page', () => {
    const lock = JSON.parse(read('lab_web/package-lock.json')).packages as Record<string, { version: string; dev?: boolean }>;
    const texts = readdirSync('public/licenses').map((f) => readFileSync(join('public/licenses', f), 'utf-8')).join('\n');
    const shipped = Object.entries(lock).filter(([k, v]) => k && !v.dev).map(([k, v]) => [k.replace(/^.*node_modules\//, ''), v.version]);
    expect(shipped.length).toBeGreaterThan(25);
    expect(shipped.filter(([name, version]) => !name.startsWith('@fontsource/') && !texts.includes(`${name} ${version} (`))).toEqual([]);
    for (const n of ['fflate', 'meshoptimizer decoder']) expect(texts).toMatch(new RegExp(`^${n} \\S+, inside three \\(MIT\\)$`, 'm'));
    for (const n of ['mcap', 'protobuf-es', 'fzstd', 'fflate', 'yaml', 'meshoptimizer', 'React', 'three.js']) expect(small).toContain(n);
    expect(texts.match(/Permission is hereby granted, free of charge/g)!.length).toBeGreaterThan(20);
  });
});
