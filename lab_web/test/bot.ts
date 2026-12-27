// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** v8.0.1: a robot of two parts and a joint, to be made wrong in one place, and what Build finds in it. */
import { expect } from 'vitest';
import { checkUrdf, type Finding } from '../src/urdf/model';

export const IN = '<inertial><mass value="1"/><inertia ixx="0.01" iyy="0.01" izz="0.01" ixy="0" ixz="0" iyz="0"/></inertial>';
interface Of { head?: string; name?: string; a?: string; b?: string; joint?: string; type?: string; axis?: string; limit?: string; more?: string }
/** Two parts and a joint. What is not given is right. */
export const bot = ({ head = '<?xml version="1.0"?>\n', name = 'bot', a = IN, b = IN, joint = '<origin xyz="0.1 0.2 0.3" rpy="0 0 0"/>', type = 'revolute', axis = '<axis xyz="0 0 1"/>', limit = '<limit lower="-1" upper="1" effort="1" velocity="1"/>', more = '' }: Of = {}) => `${head}<robot name="${name}">
<link name="a">${a}</link>
<link name="b">${b}</link>
<joint name="j" type="${type}"><parent link="a"/><child link="b"/>
${joint}
${axis}${limit}</joint>
${more}</robot>
`;
export const found = (text: string) => checkUrdf(text).findings;
export const of = (text: string) => found(text).map((f): [string, number, string] => [f.level, f.line, f.message]);
export const one = (text: string, level: Finding['level'], line: number, says: RegExp) => { const f = of(text); expect(f).toEqual([[level, line, expect.stringMatching(says)]]); };
/** The stops of a file that can still be drawn: only a simulator or ROS refuses it. */
export const drawn = (text: string) => { const c = checkUrdf(text); return !!c.robot && c.findings.every((f) => f.level === 'warning' || f.physics); };
