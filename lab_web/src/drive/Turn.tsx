// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: on a phone COCO is driven with the phone held sideways. The tap that starts a drive turns the screen (play/phone.ts); this waits until it stands, and
 * asks for the phone to be turned where a browser refuses, or where nobody has tapped yet: a link straight into a drive. Turned, the drive begins by itself.
 * Gautham, 2026-12-29: "play mode only needs to be in landscape". A phone that is turned upright during a drive is asked again (the drive pauses, and
 * STOP stays), and there is no "Drive upright".
 */
import { useEffect, useRef, useState } from 'react';
import { useMedia } from '../design/useMedia';
import { enterPhonePlay, isHandset, isTurning, UPRIGHT } from '../play/phone';

export type TurnWait = 'no' | 'turning' | 'ask';
/** 'no': nothing to wait for; 'turning': the screen is on its way; 'ask': somebody has to turn the phone. Only a phone held upright waits. */
export function turnWait(o: { hand: boolean; upright: boolean; busy: boolean }): TurnWait {
  if (!o.hand || !o.upright) return 'no';
  return o.busy ? 'turning' : 'ask';
}

export interface Turn { wait: TurnWait; refused: boolean; again(): void }
export function useTurn(): Turn {
  const [hand] = useState(isHandset), held = useMedia(UPRIGHT), [busy, setBusy] = useState(() => !!isTurning()), [refused, setRefused] = useState(false), [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!busy) return;
    let mine = true;
    void Promise.resolve(isTurning()).then((ok) => { if (!mine) return; setBusy(false); if (asked) setRefused(ok === false); });
    return () => { mine = false; };
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    wait: turnWait({ hand, upright: held, busy }), refused,
    again: () => { void enterPhonePlay(); setAsked((n) => n + 1); setBusy(true); },
  };
}

/** `note`: with real ROS 2 COCO goes on in Gazebo meanwhile */
export function TurnPhone({ turn, note = null }: { turn: Turn; note?: string | null }) {
  const box = useRef<HTMLElement>(null);
  // it takes the place of what one was doing: a screen reader hears it, and goes on in the open page when the phone is back on its side
  useEffect(() => { box.current?.focus({ preventScroll: true }); return () => document.querySelector<HTMLElement>('.dr-sheet')?.focus({ preventScroll: true }); }, []);
  return <section ref={box} className="dr-turn" role="dialog" tabIndex={-1} aria-labelledby="turn-title" aria-describedby="turn-says" data-testid="turn-phone">
    <h1 id="turn-title">Turn your phone sideways</h1>
    {turn.refused && <p role="status">This browser does not turn the screen by itself. If the picture stays upright, the phone’s own rotation is switched off.</p>}
    <p id="turn-says">COCO is driven with the phone on its side, as a game is: the world is wide, and your thumbs have room on both sides.</p>
    {note && <p role="note">{note}</p>}
    <button type="button" className="cl-go" data-testid="turn-again" onClick={turn.again}>Turn the screen</button>
  </section>;
}
