// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: on a phone COCO is driven with the phone held sideways. The tap that starts a drive turns the screen (play/phone.ts); this waits until it stands, and
 * asks for the phone to be turned where a browser refuses, or where nobody has tapped yet: a link straight into a drive. Turned, the drive begins by itself.
 */
import { useEffect, useState } from 'react';
import { useMedia } from '../design/useMedia';
import { drivesUpright, driveUpright, enterPhonePlay, isHandset, isTurning, UPRIGHT } from '../play/phone';

export interface Turn { /** 'no': nothing to wait for; 'turning': the screen is on its way; 'ask': somebody has to turn the phone */ wait: 'no' | 'turning' | 'ask'; refused: boolean; again(): void; upright(): void }
/** `started`: who drives already is not asked: the view follows the phone. */
export function useTurn(started: boolean): Turn {
  const [hand] = useState(isHandset), held = useMedia(UPRIGHT), [fine, setFine] = useState(drivesUpright), [busy, setBusy] = useState(() => !!isTurning()), [refused, setRefused] = useState(false), [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!busy) return;
    let mine = true;
    void Promise.resolve(isTurning()).then((ok) => { if (!mine) return; setBusy(false); if (asked) setRefused(ok === false); });
    return () => { mine = false; };
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    wait: !hand || !held || fine || started ? 'no' : busy ? 'turning' : 'ask', refused,
    again: () => { void enterPhonePlay(); setAsked((n) => n + 1); setBusy(true); },
    upright: () => { driveUpright(); void enterPhonePlay(); setFine(true); },
  };
}

export function TurnPhone({ turn }: { turn: Turn }) {
  return <section className="dr-turn" aria-labelledby="turn-title" data-testid="turn-phone">
    <h1 id="turn-title">Turn your phone sideways</h1>
    {turn.refused && <p role="status">This browser does not turn the screen by itself. If the picture stays upright, the phone’s own rotation is switched off.</p>}
    <button type="button" className="cl-go" data-testid="turn-again" onClick={turn.again}>Turn the screen</button>
    <button type="button" className="dr-turn-up" data-testid="drive-upright" onClick={turn.upright}>Drive upright</button>
  </section>;
}
