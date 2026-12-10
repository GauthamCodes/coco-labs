// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V5.5: one launch for every live audit timing (first goals, vitals, startup, concepts, personas,
 * demo). Each run states which renderer it wants, records the renderer it got, and stops if
 * the two differ.
 *
 * Between 2026-12-08 06:06 and the reboot on 2026-12-10, the installed NVIDIA libraries
 * (580.196.07) did not match the loaded driver (580.178.04). During that time the old
 * `--use-angle=gl` launch quietly rendered on SwiftShader at about one frame per second. Those V5.3
 * and V5.4 timings were compared with V4 measurements taken on the GPU (docs/v5/V5_STATUS.md).
 *
 *   G1_GPU=nvidia    the laptop's RTX 4050 (tools/g1/gpu.mjs); the run fails on any other renderer
 *   G1_GPU=software  SwiftShader, labelled as such; the run fails on any other renderer
 *   unset            refused: a timing must say which renderer it measured
 */
import { GPU, assertGpu, launchOptions, machine, renderer } from '../g1/gpu.mjs';

export { machine };

export function auditLaunchOptions() {
  if (!process.env.G1_GPU) {
    throw new Error('Set G1_GPU=nvidia for laptop timings or G1_GPU=software for a labelled SwiftShader run.');
  }
  return launchOptions();
}

/** Launch Chromium for an audit and return it with the checked renderer and the machine's state. */
export async function launchAudit(chromium) {
  const browser = await chromium.launch(auditLaunchOptions());
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const gl = await renderer(page);
    assertGpu(gl);
    return { browser, audit: { gpu: GPU, renderer: gl, browser: browser.version(), machine: machine() } };
  } catch (error) {
    await browser.close();
    throw error;
  } finally {
    await context.close().catch(() => {});
  }
}

/** The renderer a page is drawing with, checked against G1_GPU. */
export async function checkedRenderer(page) {
  const gl = await renderer(page);
  assertGpu(gl);
  return gl;
}
