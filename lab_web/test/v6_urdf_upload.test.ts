// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cocoForBrowser } from '../src/urdf/edit';
import { zipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js';
import { sanitizeForGazebo } from '../src/urdf/sanitize';
import { LIMITS, readUpload, resolveIn, UploadError } from '../src/urdf/upload';
import { checkUrdf, PLUGIN_ALLOWLIST } from '../src/urdf/model';

const RAW = readFileSync('tools/assets/coco_robo2.urdf', 'utf-8');
const COCO = cocoForBrowser(RAW);

describe('sanitising an upload for a hosted Gazebo spawn: no unapproved plugin or file survives', () => {
  it("COCO's own file as an upload: ros2_control, detachable joints and the camera go; odometry stays", () => {
    const meshes = new Set(checkUrdf(COCO).robot!.files.map((f) => f.path));
    const s = sanitizeForGazebo(COCO, meshes);
    const r = checkUrdf(s.text).robot!;
    expect(r.links).toHaveLength(16);
    expect(r.joints).toHaveLength(15);
    expect(r.plugins.map((p) => p.filename)).toEqual(['gz-sim-odometry-publisher-system']);
    expect(r.sensors).toEqual([]);
    expect(s.text).not.toMatch(/ros2_control|detachable|\$\(find/);
    expect(s.removed.some((x) => x.what === '<ros2_control>')).toBe(true);
  });

  it('hostile input: a library path, a look-alike name, a nested include, a script, a sensor, a texture, a URL mesh', () => {
    const evil = `<robot name="e">
      <link name="a"><inertial><mass value="1"/><inertia ixx="1" iyy="1" izz="1"/></inertial>
        <visual><geometry><mesh filename="https://evil.example/x.stl"/></geometry><material name="m"><texture filename="http://evil.example/t.png"/></material></visual>
        <visual><geometry><mesh filename="package://p/meshes/ok.stl"/></geometry></visual></link>
      <gazebo><plugin filename="/tmp/evil.so" name="x"/></gazebo>
      <gazebo><plugin filename="gz-sim-joint-state-publisher-system-evil" name="y"/></gazebo>
      <gazebo><plugin filename="gz-sim-diff-drive-system" name="dd"/></gazebo>
      <gazebo reference="a"><mu1>0.8</mu1><material>Gazebo/Red</material><include><uri>model://x</uri></include><sensor name="cam" type="camera"/></gazebo>
      <gazebo><plugin filename="gz-sim-joint-state-publisher-system" name="jsp"><topic>joints</topic><config_file>/etc/passwd</config_file><nested><uri>file:///x</uri></nested></plugin></gazebo>
    </robot>`;
    const s = sanitizeForGazebo(evil, new Set(['package://p/meshes/ok.stl']));
    const r = checkUrdf(s.text).robot!;
    expect(r.plugins.map((p) => p.filename)).toEqual(['gz-sim-joint-state-publisher-system']);
    expect(r.files.map((f) => f.path)).toEqual(['package://p/meshes/ok.stl']);
    expect(s.text).not.toMatch(/evil|passwd|file:|model:\/\/|<include|<sensor|<texture|<material>Gazebo/);
    expect(s.text).toMatch(/<mu1>0\.8<\/mu1>/);
    expect(sanitizeForGazebo('<robot name="r" xmlns:xacro="http://www.ros.org/wiki/xacro"><link name="a"/></robot>', new Set()).text).not.toMatch(/http/);
    expect(s.text).toMatch(/<topic>joints<\/topic>/);
    // diff drive only with the template
    expect(checkUrdf(sanitizeForGazebo(evil, new Set(['package://p/meshes/ok.stl']), true).text).robot!.plugins.map((p) => p.filename)).toContain('gz-sim-diff-drive-system');
  });

  it('every allowlisted name is a plain gz-sim system name (no path, no ROS bridge)', () => {
    for (const k of Object.keys(PLUGIN_ALLOWLIST)) { expect(k).not.toMatch(/[/\\]|\.so|ros/); }
  });
});

describe('reading an upload: .urdf or .zip, with limits', () => {
  const urdf = '<robot name="r"><link name="a"><visual><geometry><mesh filename="package://my_robot/meshes/body.stl"/></geometry></visual></link></robot>';
  it('a zip: finds the URDF, resolves package:// and relative paths inside it, skips other files', () => {
    const zip = zipSync({ 'my_robot/urdf/r.urdf': strToU8(urdf), 'my_robot/meshes/body.stl': new Uint8Array(84), 'my_robot/README.md': strToU8('x'), 'my_robot/.hidden.stl': new Uint8Array(84) });
    const u = readUpload('r.zip', zip);
    expect(u.urdfPath).toBe('my_robot/urdf/r.urdf');
    expect([...u.files.keys()]).toEqual(['my_robot/meshes/body.stl']);
    expect(u.skipped.sort()).toEqual(['my_robot/.hidden.stl', 'my_robot/README.md']);
    expect(resolveIn(u.files, u.urdfPath, 'package://my_robot/meshes/body.stl')).toBe('my_robot/meshes/body.stl');
    expect(resolveIn(u.files, u.urdfPath, '../meshes/body.stl')).toBe('my_robot/meshes/body.stl');
    expect(resolveIn(u.files, u.urdfPath, 'https://example.com/meshes/body.stl')).toBeNull();
    expect(resolveIn(u.files, u.urdfPath, 'file:///my_robot/meshes/body.stl')).toBeNull();
    expect(resolveIn(u.files, u.urdfPath, '/my_robot/meshes/body.stl')).toBeNull();
  });
  it('refuses: too big, too many files, a bomb by declared size, no URDF, a wrong type', () => {
    expect(() => readUpload('r.zip', new Uint8Array(LIMITS.zip_bytes + 1))).toThrow(/limit is 25 MB/);
    const many: Record<string, Uint8Array> = {}; for (let k = 0; k <= LIMITS.entries; k++) many[`m/${k}.stl`] = new Uint8Array(1);
    expect(() => readUpload('r.zip', zipSync(many, { level: 0 }))).toThrow(/more than 400 files/);
    const bomb = zipSync({ 'r.urdf': strToU8(urdf), 'big.stl': new Uint8Array(LIMITS.file_bytes + 1) }, { level: 9 });
    expect(bomb.length).toBeLessThan(200_000);
    expect(() => readUpload('r.zip', bomb)).toThrow(/limit is 30 MB a file/);
    expect(() => readUpload('r.zip', zipSync({ 'a.stl': new Uint8Array(4) }))).toThrow(/no \.urdf/);
    expect(() => readUpload('r.exe', new Uint8Array(4))).toThrow(UploadError);
  });
});
