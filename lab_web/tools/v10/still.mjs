// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: stills of the world as the site draws it, from any place, with the model's own scan at COCO's place: for judging the look beside the target
 * and for the pictures the pages show first. Needs the development server (npx vite --port 5199 --host 127.0.0.1).
 *
 *   node tools/v10/still.mjs SHOTS.json OUTDIR [name …] [--gpu nvidia|intel] [--site URL]
 *
 * SHOTS.json: { name: { spec, scene: "first_scene.py's file", from: [x, y, z], to: [x, y, z], fov, size: [w, h], scale, tier, sensors, plan, goal: false for no pin at its end, coco: [x, y, th], bright: 1.4,
 *   alone: COCO without the hall, bare: without the data of its scene, cut: how high the hall is cut open (m), dark: how much lighter its shadows are, grid: how far apart its lines are (m), frames: { link: length of its axes (m) } } }
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; };
const gpu = opt('--gpu', 'nvidia'), site = opt('--site', 'http://127.0.0.1:5199/coco-labs/'), [list, out, ...names] = args;
const shots = JSON.parse(readFileSync(list, 'utf-8')), env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env });
mkdirSync(out, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.log('page error', String(e).slice(0, 600)));
  await page.goto(site + '?view=about');
  for (const [name, shot] of Object.entries(shots)) {
    if (names.length && !names.includes(name)) continue;
    const scene = shot.scene ? JSON.parse(readFileSync(shot.scene.startsWith('/') ? shot.scene : resolve(dirname(list), shot.scene), 'utf-8')) : null, t = Date.now();
    const draw = async () => page.evaluate(async ({ base, shot, scene }) => {
      const { GameRenderer } = await import(/* @vite-ignore */ base + 'src/game/render/GameRenderer.ts');
      const { describe } = await import(/* @vite-ignore */ base + 'src/game/world/describe.ts');
      const [w, h] = shot.size ?? [1440, 810], canvas = document.createElement('canvas'), scale = shot.scale ?? 1;
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:99`;
      document.body.append(canvas);
      Object.defineProperty(window, 'devicePixelRatio', { value: scale, configurable: true });
      const spec = await (await fetch(`${base}generated/arena/${shot.spec ?? 'coco_depot_v1.json'}`)).json(), r = new GameRenderer(canvas, shot.tier ?? 'high', 'day');
      const t0 = performance.now();
      const look = describe(spec);
      // cut open: what stands higher ends at the cut, what hangs above it is not there. And what stands there only in this picture
      if (shot.cut) look.parts = look.parts.filter((p) => p.min[2] < shot.cut && !['ceiling', 'fixture', 'exit'].includes(p.mat)).map((p) => (p.max[2] > shot.cut ? { ...p, max: [p.max[0], p.max[1], shot.cut] } : p));
      for (const [k, [mat, min, max]] of (scene?.props ?? []).entries()) look.parts.push({ id: `prop${k}`, shape: 'box', mat, cls: 'solid', footprint: `prop${k}`, min, max });
      await r.loadWorld(look, null, spec.robot.radius);
      const t1 = performance.now();
      await r.loadRobot(`${base}assets3d/coco.glb`);
      r.pose = shot.coco ?? scene?.pose ?? [23, 6, 0];
      const actors = scene?.actors ?? [];
      if (actors.length) r.setActors(shot.actors ?? actors);
      const camera = r.cam.camera;
      r.cam.update = () => { camera.fov = shot.fov; camera.near = 0.05; camera.updateProjectionMatrix(); camera.position.set(...shot.from); camera.up.set(0, 0, 1); camera.lookAt(...shot.to); };
      r.setSensors(shot.sensors ?? true);
      if (shot.arm ?? scene?.arm) r.setArm(shot.arm ?? scene.arm);
      await r.precompile();
      r.frame(1 / 60);
      if (scene) r.setScan(Float32Array.from(scene.ranges, (v) => v ?? Infinity), scene.lidar, scene.lidar.mount, scene.lidar.range_max, { tf: null, tickPose: scene.pose, v: 0, w: 0, goal: null });
      if (scene?.objects) r.setObjects(new Map(scene.objects.map((o) => [o.id, o])), scene.objects.map((o) => [o.id, o.x, o.y, 0, 'placed']));
      if (scene?.data && !shot.bare) (await import(/* @vite-ignore */ base + 'tools/v10/data3d.js')).drawData(r, scene.data);
      if (shot.plan) { r.setPlan(shot.plan); if (shot.goal !== false) r.setGoal(shot.plan[shot.plan.length - 1]); }
      if (shot.cut) { r.fogDensity = 0; if (r.scene.fog) r.scene.fog.density = 0; r.scene.traverse((o) => { if (o.name === 'lamps:glow') o.visible = false; }); }
      if (shot.dark) { const { LIGHT } = await import(/* @vite-ignore */ base + 'src/game/world/light.ts'); LIGHT.uDark.value = LIGHT.uDark.value.clone().multiplyScalar(shot.dark); }
      if (shot.ground) { const THREE = await import(/* @vite-ignore */ base + 'node_modules/three/build/three.module.js'), g = new THREE.GridHelper(160, 80, 0x24507c, 0x16304c); g.rotation.x = Math.PI / 2; g.position.set(24, 16, -0.05); r.scene.add(g); camera.far = 300; }
      if (shot.alone) { r.world.group.visible = false; r.scene.fog = null; for (const a of r.dayActors.values()) a.visible = false; r.scene.background.set(0x030508); }
      if (shot.grid || shot.frames) {
        const THREE = await import(/* @vite-ignore */ base + 'node_modules/three/build/three.module.js'), basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, fog: false });
        if (shot.grid) {   // thin quads instead of lines, so that they stay thin and even; every tenth is brighter
          const [x, y] = r.pose, half = 24, n = Math.round(half / shot.grid), fade = (m) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\n  vW = (modelMatrix * vec4(transformed, 1.0)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <opaque_fragment>', `#include <opaque_fragment>\n  gl_FragColor.a *= exp(-0.1 * distance(vW.xy, vec2(${x.toFixed(3)}, ${y.toFixed(3)})));`); }; return m; };
          const many = [[], []]; for (let k = -n; k <= n; k++) for (const along of [0, 1]) many[k % 10 ? 0 : 1].push([k * shot.grid, along]);
          many.forEach((list, big) => { const w = big ? 0.0032 : 0.0018, q = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), fade(basic(big ? 0x4d92ee : 0x2f6cb8, big ? 0.95 : 0.85)), list.length), at = new THREE.Matrix4(); list.forEach(([d, along], i) => { at.makeScale(along ? 2 * half : w, along ? w : 2 * half, 1).setPosition(along ? 0 : d, along ? d : 0, 0); q.setMatrixAt(i, at); }); q.position.set(x, y, big ? 0.0004 : 0.0002); q.frustumCulled = false; r.scene.add(q); });
        }
        for (const [link, long] of Object.entries(shot.frames ?? {})) {
          r.robot.updateMatrixWorld(true); let node = null; r.robot.traverse((o) => { if (o.name === `link:${link}` || o.name === `link${link}`) node = o; });
          if (!node) throw new Error(`no link ${link}`);
          const g = new THREE.Group(); [[0xff4b3e, [1, 0, 0]], [0x86e07a, [0, 1, 0]], [0x5aa5ff, [0, 0, 1]]].forEach(([colour, d]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(long * 0.016 + 0.0012, long * 0.016 + 0.0012, long, 12), basic(colour)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)); m.position.set(...d).multiplyScalar(long / 2); m.material.depthTest = false; m.renderOrder = 60; g.add(m); });
          node.matrixWorld.decompose(g.position, g.quaternion, new THREE.Vector3()); r.scene.add(g);
        }
      }
      if (shot.bright) r.renderer.toneMappingExposure *= shot.bright;
      if (scale > r.renderer.getPixelRatio()) { r.renderer.setPixelRatio(scale); r.resize(); }   // a device never draws finer than two points in one; a picture that is scaled down afterwards may
      for (let k = 0; k < 14; k++) r.frame(1 / 60);
      const url = canvas.toDataURL('image/png'), info = { world: Math.round(t1 - t0), draws: r.stats.draws, triangles: r.stats.triangles, px: [canvas.width, canvas.height] };
      r.dispose(); canvas.remove();
      return { url, info };
    }, { base: new URL(site).pathname, shot, scene }), { url, info } = await draw().catch(async (e) => { if (!/context was destroyed/.test(String(e))) throw e; await page.waitForTimeout(1500); return draw(); });   // (the server reloads the page after a change)
    writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, JSON.stringify(info), Date.now() - t, 'ms');
  }
} finally { await browser.close(); }
