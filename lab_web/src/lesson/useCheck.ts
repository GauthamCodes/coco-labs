// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: testing an answer on trips the reader can't see. COCO's model runs in this browser, in the course's sandbox
 * worker, and the course's own grader decides (coco_lab.course.grade). A run that stops early never becomes a result.
 */
import { useEffect, useRef, useState } from 'react';
import { parseGrade } from '../course/grader';
import { lessonProgress, updateLesson } from '../course/progress';
import type { Answer, Grade } from '../course/types';
import { savesData } from '../home/useSeen';
import { CALL_LIMIT_MS, Sandbox, type Chunk, type Family } from '../studio/sandbox';

export interface Checked<A extends Answer> { answer: A; grade?: Grade; trouble?: string }

/** `near`: the exercise is close to the screen. The model takes a few seconds to start, so it starts then, unless the reader is saving data. `testing`: what to say while it works. */
export function useCheck<A extends Answer>(exercise: string, lesson: string, near: boolean, testing: string, family: Family = 'planning') {
  const [doing, setDoing] = useState<string | null>(null), [found, setFound] = useState<Checked<A> | null>(null);
  const [seconds, setSeconds] = useState(0);
  const box = useRef<Sandbox | null>(null), model = () => (box.current ??= new Sandbox());
  /** Stop the model: the next press starts a fresh one. */
  const drop = (mine: Sandbox | null) => { mine?.terminate(); if (box.current === mine) box.current = null; };
  useEffect(() => { if (near && !savesData()) { const mine = model(); mine.start().catch(() => drop(mine)); } }, [near]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => drop(box.current), []);   // eslint-disable-line react-hooks/exhaustive-deps

  // how long it has been going on, for whoever waits
  useEffect(() => {
    if (!doing) return;
    const from = performance.now(), tick = setInterval(() => setSeconds(Math.round((performance.now() - from) / 1000)), 1000);
    return () => { clearInterval(tick); setSeconds(0); };
  }, [doing]);

  const test = async (answer: A) => {
    if (doing) return;
    const mine = model();
    let trouble = 'The test could not start. Check your connection and press the button again.';
    setFound(null);
    try {
      setDoing(mine.bootMemory ? testing : 'Starting COCO’s model in this page. This takes longest the first time.');
      await mine.start();
      setDoing(testing);
      trouble = 'The test stopped early, so it does not count. Press the button again.';
      const end = await mine.run({ op: 'grade', exercise, answer }, family);
      if (box.current !== mine) return;   // the reader has left the page
      if (!end.ok) {
        if (end.reason === 'time_limit') trouble = `The test took longer than ${CALL_LIMIT_MS[family] / 1000} seconds, so it was stopped. Press the button to try again.`;
        throw new Error(end.message);
      }
      const grade = parseGrade(end.result, exercise), { passed, digest } = grade;
      setFound({ answer, grade });
      updateLesson(lesson, (p) => ({ ...p, attempts: p.attempts + 1, ...(passed && !p.passed ? { passed, digest, answer, at: new Date().toISOString() } : {}) }));
    } catch {
      drop(mine);
      setFound({ answer, trouble });
    } finally { setDoing(null); }
  };
  /** Something else for the same model to do with the reader's code: its answer as text, or null, and then `lost` says why. */
  const [lost, setLost] = useState<string | null>(null);
  const ask = async (request: Record<string, unknown>, saying: string, onChunk?: (c: Chunk) => void): Promise<string | null> => {
    if (doing) return null;
    const mine = model();
    let why = 'Python could not start. Check your connection and press the button again.';
    setLost(null);
    try {
      setDoing(mine.bootMemory ? saying : 'Starting Python in this page. This takes longest the first time.');
      await mine.start();
      setDoing(saying);
      const end = await mine.run(request, family, onChunk);
      if (box.current !== mine) return null;   // the reader has left the page
      if (!end.ok) {
        why = end.reason === 'time_limit' ? `One call of your code took longer than ${CALL_LIMIT_MS[family] / 1000} seconds, so it was stopped. Is there a loop that never ends?` : `Your code was stopped: ${end.message}.`;
        throw new Error(end.message);
      }
      return end.result;
    } catch { drop(mine); setLost(why); return null; } finally { setDoing(null); }
  };
  return { doing, seconds, found, lost, ask, test, clear: () => { if (!doing) setFound(null); }, passed: lessonProgress(lesson).passed };
}
