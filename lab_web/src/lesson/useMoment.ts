// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a moment in a recording that the reader looks for. The recording on the page says when it was, so the answer is
 * judged at once, by the rule of the course's own grader: within so many tenths of a second. tools/test_lesson_model.py
 * holds the moments to that grader, and test/v9_chapters.test.ts the tenths to the course.
 */
import { useState } from 'react';
import { lessonProgress, updateLesson } from '../course/progress';
import { finish } from './Chapter';

export function useMoment(lesson: string, moment: number | undefined, within: number) {
  const [right, setRight] = useState<boolean | null>(null);
  const tell = (tick: number) => {
    if (moment === undefined) return;
    const found = Math.abs(tick - moment) <= within;
    setRight(found);
    if (found) finish(lesson, { answer: { tick } }); else updateLesson(lesson, (p) => ({ ...p, attempts: p.attempts + 1 }));
  };
  return { right, tell, clear: () => setRight(null), passed: lessonProgress(lesson).passed };
}
