// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the lesson "A* against Dijkstra" says who was right when both searches have been watched, not before. Choose an
 * answer, press "Watch both", go to the end of the race, and return what the page then says about the answer.
 */
import assert from 'node:assert/strict';

export async function answerLesson(page, choice) {
  await page.getByRole('radio', { name: choice }).click();
  assert.equal(await page.getByTestId('verdict').count(), 0, 'the lesson gives its answer away before the race');
  await page.locator('#question').getByRole('link', { name: 'Watch both' }).click();
  const race = page.getByTestId('search-race');
  await race.and(page.locator('[data-ready=true]')).waitFor();
  await race.getByRole('slider').press('End');
  return page.getByTestId('verdict').innerText();
}
