// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the two short clips on Home (src/home/Home.tsx), each with its first frame as the still picture.
 *
 *   npx vite --port 5199 --host 127.0.0.1          (once, in lab_web/; ffmpeg needs libx264 and libwebp)
 *   node tools/v9/record_clips.mjs [depot|gazebo] [http://127.0.0.1:5199/coco-labs/]   -> public/home/<name>.mp4, <name>.webp
 *
 * depot, MODEL: the browser's model drives COCO to two goals, through the session the Drive screen uses, stepped by hand;
 * its poses, wheel speeds, plan and actors are kept. The Drive screen's renderer ('day' look, high tier) then draws that
 * run frame by frame. Only the camera is placed here. The end melts into the moment before the beginning, so the loop
 * has no jump: COCO has the same place in both pictures, and only what is around it changes. It takes about a minute.
 * gazebo, STACK: docs/images/pick_demo.gif, every frame as it was recorded and at its own speed. The loop starts where
 * the gripper has closed on the cylinder, so the still picture shows what the caption says.
 */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

/** Metres in the map's frame, and seconds. COCO waits before the second goal so that the forklift crosses the aisle's end as the film begins, `start` seconds after that goal. */
const RUN = { gap: [24.2, 18.9], wait: 6.9, aisle: [31.2, 17.3], start: 4.6 };
const FILM = { size: [1280, 720], fps: 60, seconds: 12.4, melt: 0.8 };
/** Behind COCO (m) and to its right (degrees), `up` high; it looks at a point this far ahead of COCO and this high. */
const CAMERA = { back: 0.95, side: 32, up: 0.42, ahead: 0.4, aim: 0.2, fov: 40 };
const GRASP = 26;   // the recording's frame

const here = dirname(fileURLToPath(import.meta.url)), out = (name) => join(here, '../../public/home', name);
const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('http')), site = args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:5199/coco-labs/';
/**
 * H.264 that phones decode in hardware, with its colours named: a player that has to guess them shifts them. A key frame every
 * 120 frames: a browser lets a film that is out of sight sleep, and must then decode from the last one before the picture moves again.
 */
const TO_YUV = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p';
const h264 = (crf) => ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', `${crf}`, '-refs', '4', '-g', '120', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-an'];

/** In the page: what the model does, from the start of the melt to the end of the film, one row for each of its steps. */
async function drive({ base, run, melt, seconds }) {
  const { GameSession } = await import(/* @vite-ignore */ base + 'src/game/session.ts');
  let got, failed;
  const s = new GameSession('depot', 'free', 1, { onWorld() {}, onTick(t) { got?.(t); }, onError(stage, message) { failed?.(new Error(`${stage}: ${message}`)); } });
  await s.whenReady();
  const step = (rows = []) => new Promise((ok, no) => { got = ok; failed = no; s.client.step(rows); });
  const goal = ([x, y]) => step([{ kind: 'goal', x, y }]);
  await step(s.world.game.setup);
  let n = 0;
  for (let t = await goal(run.gap); !t.arrived; n++) { if (n > 1500) throw new Error('COCO did not arrive in the gap'); t = await step(); }
  for (n = 0; n < Math.round(run.wait * 10); n++) await step();
  const first = await goal(run.aisle), plan = first.plans.at(-1), ticks = [], from = Math.round((run.start - melt) * 10);
  for (n = 1; n <= Math.round((run.start + seconds) * 10) + 3; n++) {
    const t = await step();
    if (t.game.avoid?.state !== 'clear') throw new Error('COCO had to give way, so it is not on the path this film draws: choose another wait');
    if (n >= from) ticks.push({ pose: t.pose, wheels: t.wheels, actors: t.game.actors });
  }
  s.close();
  return { path: [first.pose.slice(0, 2), ...plan.waypoints], goal: plan.goal.slice(0, 2), ticks };
}

/** In the page: the film. window.next() draws its next frame and gives the picture. */
async function stage({ base, run: { path, goal, ticks }, film: { size: [w, h], fps, seconds, melt }, camera: c }) {
  const { GameRenderer } = await import(/* @vite-ignore */ base + 'src/game/render/GameRenderer.ts');
  const { describe } = await import(/* @vite-ignore */ base + 'src/game/world/describe.ts');
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
  document.body.append(canvas);
  const spec = await (await fetch(`${base}generated/arena/coco_depot_v1.json`)).json(), r = new GameRenderer(canvas, 'high', 'day');
  await r.loadWorld(describe(spec), null, spec.robot.radius);
  await r.loadRobot(`${base}assets3d/robot_high.glb`);
  r.setPlan(path); r.setGoal(goal);

  // the model steps ten times a second: a smooth curve runs through every one of its poses
  const last = ticks.length - 1, near = (a, k) => (k < 0 ? a[0] + k * (a[1] - a[0]) : k > last ? a[last] + (k - last) * (a[last] - a[last - 1]) : a[k]);   // past either end, straight on
  const at = (a, u) => {
    const k = Math.floor(u), f = u - k, [p, q, s, t] = [-1, 0, 1, 2].map((d) => near(a, k + d));
    return q + 0.5 * f * (s - p + f * (2 * p - 5 * q + 4 * s - t + f * (3 * (q - s) + t - p)));
  };
  const x = ticks.map((t) => t.pose[0]), y = ticks.map((t) => t.pose[1]), yaw = [];
  for (const { pose: [, , a] } of ticks) { const was = yaw.at(-1) ?? a; yaw.push(was + Math.atan2(Math.sin(a - was), Math.cos(a - was))); }
  // the camera follows a calmer line: each value averaged with those around it, over about `sigma` seconds either way
  const calm = (a, sigma) => a.map((_, k) => {
    let sum = 0, all = 0;
    for (let d = -40; d <= 40; d++) { const share = Math.exp(-0.5 * (d / 10 / sigma) ** 2); sum += share * near(a, k + d); all += share; }
    return sum / all;
  });
  const cx = calm(x, 0.4), cy = calm(y, 0.4), cyaw = calm(yaw, 0.9), cam = r.cam.camera;
  let u = 0;
  r.cam.update = () => {
    const [X, Y, a] = [at(cx, u), at(cy, u), at(cyaw, u)], from = a + (c.side * Math.PI) / 180;
    cam.fov = c.fov; cam.updateProjectionMatrix();
    cam.position.set(X - c.back * Math.cos(from), Y - c.back * Math.sin(from), c.up);
    cam.lookAt(X + c.ahead * Math.cos(a), Y + c.ahead * Math.sin(a), c.aim);
  };
  await r.precompile();

  // drawn at twice the size and scaled down, so edges are smooth
  const small = document.createElement('canvas'), g = small.getContext('2d');
  small.width = w; small.height = h; g.imageSmoothingQuality = 'high';
  let drawn = 0;
  const draw = () => {
    u = (drawn / fps) * 10;
    r.pose = [at(x, u), at(y, u), at(yaw, u)];
    if (!drawn) { r.setActors(ticks[0].actors); r.frame(0); }
    if (drawn % (fps / 10) === 0) { const next = ticks[Math.round(u) + 1]; r.setActors(next.actors); r.wheelSpeed = next.wheels; }   // on their way to where the next step has them
    r.frame(1 / fps);
    g.drawImage(canvas, 0, 0, w, h);
    drawn++;
  };
  const lead = [], M = melt * fps, N = seconds * fps;
  while (lead.length < M) { draw(); lead.push(await createImageBitmap(small)); }
  let n = 0;
  window.next = () => {
    draw();
    const m = n - (N - M), f = (m + 1) / (M + 1);
    if (m >= 0) { g.globalAlpha = f * f * (3 - 2 * f); g.drawImage(lead[m], 0, 0); g.globalAlpha = 1; }
    return n++ ? { png: small.toDataURL() } : { png: small.toDataURL(), still: small.toDataURL('image/webp', 0.86) };
  };
  return N;
}

async function depot() {
  const bytes = (url) => Buffer.from(url.split(',')[1], 'base64');
  const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  try {
    const [width, height] = FILM.size, page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await page.routeWebSocket(/./, () => {});   // a file saved meanwhile must not reload the page
    await page.goto(site + '?view=about');
    const base = new URL(site).pathname, run = await page.evaluate(drive, { base, run: RUN, ...FILM });
    const frames = await page.evaluate(stage, { base, run, film: FILM, camera: CAMERA });
    const ffmpeg = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', `${FILM.fps}`, '-i', '-', '-vf', TO_YUV, ...h264(23), out('depot.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = once(ffmpeg, 'close');
    for (let n = 0; n < frames; n++) {
      const { png, still } = await page.evaluate(() => window.next());
      if (still) writeFileSync(out('depot.webp'), bytes(still));
      if (!ffmpeg.stdin.write(bytes(png))) await once(ffmpeg.stdin, 'drain');
    }
    ffmpeg.stdin.end();
    if ((await done)[0]) throw new Error('ffmpeg failed');
  } finally { await browser.close(); }
}

function gazebo() {
  const gif = join(here, '../../../docs/images/pick_demo.gif'), crop = 'crop=640:446:0:0';   // H.264 needs an even height: the lowest of 447 rows goes
  const turn = `[0]split[a][b];[a]trim=start_frame=${GRASP},setpts=PTS-STARTPTS[grasp];[b]trim=end_frame=${GRASP},setpts=PTS-STARTPTS[reach];[grasp][reach]concat,${crop},${TO_YUV}`;
  for (const how of [['-filter_complex', turn, '-fps_mode', 'vfr', ...h264(16), out('gazebo.mp4')], ['-vf', `select=eq(n\\,${GRASP}),${crop}`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '90', out('gazebo.webp')]]) {
    if (spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', gif, ...how], { stdio: 'inherit' }).status) throw new Error('ffmpeg failed');
  }
}

const clips = { depot, gazebo };
for (const name of only ? [only] : Object.keys(clips)) {
  await clips[name]();
  for (const file of [`${name}.mp4`, `${name}.webp`]) console.log(file, statSync(out(file)).size);
}
