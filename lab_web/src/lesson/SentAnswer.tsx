// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the answer in an old puzzle link, scored again in this page by the same rules as then (coco_lab.play.score). */
import { useEffect, useState } from 'react';
import { ArenaClient } from '../arena/client';
import type { PlayResult } from '../play/best';
import { loadLevels } from '../play/levels';
import { decodeScore } from '../play/share';

const LOST = 'This link should hold somebody’s answer, but we can’t read it. Perhaps a part of it is missing.';

/** What it came to, in words. */
export function inWords(r: PlayResult, inputs: unknown): string {
  const n = (name: string) => Number(r.metrics.find((m) => m.name === name)?.value);
  if (!r.valid) return 'It breaks a rule, so it has no score.';
  switch (r.challenge) {
    case 'next-node': return `They named the next ten squares of a longer search, and ${n('matches')} were right.`;
    case 'beat-the-planner': return `Their way costs ${n('your_cost').toFixed(1)}. The cheapest costs ${n('optimal_cost').toFixed(1)}.`;
    case 'search-the-bays': return `They look in the bays in the order ${(inputs as number[]).map((i) => i + 1).join(', ')}, and drive ${n('expected_cost').toFixed(1)} metres on average. The best order needs ${n('optimal_expected_cost').toFixed(1)}.`;
    case 'race-the-ghost': return `Their race took ${n('time_s').toFixed(1)} seconds, and COCO’s planner needs ${Number(/([\d.]+) s/.exec(r.metrics.find((m) => m.name === 'time_s')?.meaning ?? '')?.[1]).toFixed(1)}.`;
    case 'map-the-arena': return `They drove ${n('path_m').toFixed(1)} metres, and their map scores ${Math.round(100 * n('f1'))} out of 100.`;
    default: return `They were ${n('error_s').toFixed(1)} seconds from the moment.`;
  }
}

export default function SentAnswer({ link }: { link: URLSearchParams }) {
  const [says, setSays] = useState('Somebody sent you their answer. We are scoring it again.');
  useEffect(() => {
    let mine = true, client: ArenaClient | undefined;
    const sent = decodeScore(link), tell = (text: string) => { if (mine) setSays(text); };
    if (!sent) { tell(LOST); return; }
    void (async () => {
      const levels = await loadLevels();
      if (!mine) return;
      client = new ArenaClient({ onError: () => tell('Their answer could not be scored here, because COCO’s model did not start.') });
      await client.whenReady();
      const r = await client.play<PlayResult>({ op: 'score', levels, submission: sent.submission, expected_hash: sent.result_hash });
      tell(`Somebody sent you their answer. ${inWords(r, sent.submission.inputs)}${r.hash === sent.result_hash || r.verified_hash === sent.result_hash ? '' : ' That is not what the link says, so it may have been changed.'}`);
    })().catch(() => tell(LOST)).finally(() => client?.close());
    return () => { mine = false; client?.close(); };
  }, [link]);
  return <p className="lesson-sent" role="status" data-testid="sent">{says}</p>;
}
