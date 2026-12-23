// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the pictures the graphics chip has been given and has not finished. A game loop hands over sixty a second however
 * slow the chip is, so on a slow one they queued up: COCO was seen seconds late, and the page stood still whenever the
 * browser waited for the queue (up to 8 s, drawn in software). With two unfinished the loop leaves the next one out: a
 * slow chip draws fewer pictures, and each shows the present.
 */
const MOST = 2;
/** A picture not reported finished by then no longer counts (ms): no driver may stop the game by never answering. */
const LOST = 5000;

type Fences = Pick<WebGL2RenderingContext, 'isContextLost' | 'fenceSync' | 'getSyncParameter' | 'deleteSync' | 'SYNC_GPU_COMMANDS_COMPLETE' | 'SYNC_STATUS' | 'SIGNALED'>;

export class Backlog {
  private readonly unfinished: { fence: WebGLSync; at: number }[] = [];
  constructor(private readonly gl: Fences) {}

  /** Right after a picture has been handed over. */
  drew(now: number) {
    const fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);   // (null once the chip is lost)
    if (fence) this.unfinished.push({ fence, at: now });
  }

  /** Whether the next picture should be left out: also while the browser has taken the chip away, which ends every wait. */
  full(now: number): boolean {
    const { gl, unfinished } = this;
    if (gl.isContextLost()) { unfinished.length = 0; return true; }
    while (unfinished.length && (now - unfinished[0].at > LOST || gl.getSyncParameter(unfinished[0].fence, gl.SYNC_STATUS) === gl.SIGNALED)) gl.deleteSync(unfinished.shift()!.fence);
    return unfinished.length >= MOST;
  }
}
