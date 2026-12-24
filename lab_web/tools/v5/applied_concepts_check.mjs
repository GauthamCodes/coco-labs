// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/applied_concepts_check.mjs SITE OUTPUT
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output, topicFilter] = process.argv.slice(2);
const results = [];
const topics = ['maps', 'control', 'dynamic', 'exploration', 'grasping', 'multirobot', 'ros2'];
for (const [device, options] of Object.entries({ desktop: { viewport: { width: 1280, height: 900 } }, landscape: nothingPhone1(true) })) {
  for (const topic of topics) {
    if (topicFilter && topic !== topicFilter) continue;
    const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
    const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const model = page.locator('[data-model-ready="true"]');
    const ready = () => model.waitFor({ timeout: 90000 });
    const caption = page.getByTestId('concept-caption');
    const advanced = () => page.locator('summary', { hasText: 'Advanced' }).click();
    const test = { device, topic };
    try {
      await page.goto(site + '?view=concepts&topic=' + topic);
      await page.getByRole('heading', { level: 1 }).waitFor();
      test.build = await page.locator('meta[name=coco-build]').getAttribute('content');
      if (topic !== 'ros2') await ready();
      if (topic === 'maps') {
        assert.match(await caption.innerText(), /seen 0 of/);
        await page.getByRole('button', { name: 'Add a scan' }).click();
        assert.match(await caption.innerText(), /has seen [1-9]\d* of/);
        await advanced();
        await page.getByLabel('Map view').selectOption('combined');
        const before = await caption.innerText();
        await page.getByRole('slider', { name: 'Buffer around obstacles' }).press('End');
        await ready();
        assert.notEqual(await caption.innerText(), before);
        const column = page.getByRole('slider', { name: 'Obstacle column' });
        const original = await column.inputValue();
        const plot = page.getByRole('img', { name: /Costmap/ });
        const box = await plot.boundingBox();
        assert.ok(box);
        const point = { x: box.width * .72, y: box.height / 2 };
        if (device === 'landscape') await plot.tap({ position: point });
        else {
          await plot.hover({ position: point });
          await page.mouse.down();
          await page.mouse.move(box.x + box.width * .79, box.y + box.height / 2);
          await page.mouse.up();
        }
        await ready();
        assert.notEqual(await column.inputValue(), original);
      } else if (topic === 'control') {
        const before = await caption.innerText();
        await page.getByRole('slider', { name: 'Look ahead' }).press('End');
        await ready();
        assert.notEqual(await caption.innerText(), before);
        const method = page.getByLabel('Steering method');
        await method.selectOption('dwa');
        await ready();
        assert.match(await caption.innerText(), /were unsafe/);
        const clear = await caption.innerText();
        await advanced();
        await page.getByRole('checkbox', { name: /Put a crate/ }).check();
        await ready();
        assert.notEqual(await caption.innerText(), clear);
        await method.selectOption('pid');
        await ready();
        const pid = await caption.innerText();
        assert.match(pid, /overshot the one-metre target/);
        await page.getByRole('slider', { name: 'Derivative gain' }).press('End');
        await ready();
        assert.notEqual(await caption.innerText(), pid);
      } else if (topic === 'exploration') {
        const old = await caption.innerText();
        await page.getByRole('button', { name: 'Explore the next spot' }).click();
        assert.notEqual(await caption.innerText(), old);
      } else if (topic === 'grasping') {
        assert.match(await caption.innerText(), /object fits/);
        const item = page.getByLabel('Object', { exact: true });
        for (const [id, reason] of [['paint_tin', /fingers/], ['low_tin', /out of reach/], ['plastic_bottle', /magnet cannot hold/]]) {
          await item.selectOption(id);
          await ready();
          assert.match(await caption.innerText(), reason);
        }
        await item.selectOption('canister');
        await ready();
        await advanced();
        await page.getByRole('slider', { name: /Move the object/ }).press('End');
        await ready();
        assert.match(await caption.innerText(), /outside the gripper window/);
      } else if (topic === 'dynamic') {
        assert.match(await caption.innerText(), /0 ticks with contact, [1-9]\d* ticks with a forklift stopped and 1 new route/);
        await page.getByRole('button', { name: 'Watch the run' }).click();
        await page.getByRole('button', { name: 'Pause the run' }).click();
        await page.getByLabel('Safety rule').selectOption('none');
        await ready();
        assert.match(await caption.innerText(), /[1-9]\d* ticks with contact/);
      } else if (topic === 'multirobot') {
        assert.match(await caption.innerText(), /2 robots got stuck/);
        const select = page.getByLabel('How should the robots plan?');
        for (const method of ['prioritised', 'cbs']) {
          await select.selectOption(method);
          await ready();
          assert.match(await caption.innerText(), /Every robot reached its goal/);
        }
        await advanced();
        await page.getByRole('slider', { name: 'Number of robots' }).press('End');
        await ready();
        assert.match(await caption.innerText(), /Every robot reached its goal/);
      } else {
        await page.getByLabel(/Which part of the route/).selectOption('tf');
        assert.match(await caption.innerText(), /TF tells the robot/);
        await page.getByRole('link', { name: 'Follow messages from my ROS 2 setup' }).click();
        await page.getByRole('heading', { name: 'Follow the ROS 2 messages' }).waitFor();
        assert.match(await caption.innerText(), /TF tells the robot/);
        await page.getByLabel('Foxglove Bridge address').waitFor();
      }
      test.comparison = await caption.innerText();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
      assert.deepEqual(errors, []);
      test.pass = true;
    } catch (error) {
      test.pass = false;
      test.error = String(error);
      console.error(device, topic, error);
    } finally {
      results.push(test);
      writeFileSync(output, JSON.stringify({ site, results }, null, 2) + '\n');
      await browser.close();
    }
    console.log(device, topic, test.pass);
  }
}
if (results.some(result => !result.pass)) process.exitCode = 1;
