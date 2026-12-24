// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Settings, from the footer of every page (Drive has its own behind Pause; both write the same few values, src/prefs.ts). */
import { useEffect, useState } from 'react';
import { ACTIONS, keyLabel, loadBindings, rebind, resetBindings, type Action } from '../arena/controls';
import { TIER_CHOICES, type TierChoice } from '../arena/render/quality';
import { Dialog } from '../design/Dialog';
import { isPhone } from '../play/phone';
import { isBool, readPref, reducedMotion, writePref } from '../prefs';
import { applyMotion } from '../design/motion';
import { notifySettings } from './settings_events';

const QUALITY: Record<TierChoice, string> = { auto: 'Automatic', high: 'High', medium: 'Medium', low: 'Low' };

function Check({ name, start, onChange }: { name: string; start: boolean; onChange(on: boolean): void }) {
  const [on, set] = useState(start);
  return <label className="cl-check"><input type="checkbox" checked={on} onChange={(e) => { set(e.target.checked); onChange(e.target.checked); notifySettings(); }} />{name}</label>;
}

/** The keys on the page that looks inside COCO; Drive's own are fixed, and listed behind Pause. */
function Keys() {
  const [bindings, setBindings] = useState(loadBindings), [waiting, setWaiting] = useState<Action | null>(null);
  useEffect(() => {
    if (!waiting) return;
    const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') { setBindings(rebind(bindings, waiting, e.code)); notifySettings(); } setWaiting(null); };
    window.addEventListener('keydown', key, { capture: true });
    return () => window.removeEventListener('keydown', key, { capture: true });
  }, [waiting, bindings]);
  return <details className="rs-fold"><summary>Keys for looking inside COCO</summary>
    <ul className="cl-keys">{ACTIONS.map((a) => <li key={a.id}><span>{a.label}</span><kbd>{bindings[a.id].map(keyLabel).join(' or ')}</kbd>
      <button type="button" className="tl-plain" aria-label={waiting === a.id ? undefined : `Change ${a.label}`} aria-pressed={waiting === a.id} onClick={() => setWaiting(a.id)}>{waiting === a.id ? 'Press a key' : 'Change'}</button></li>)}</ul>
    <button type="button" className="tl-plain" onClick={() => { setBindings(resetBindings()); notifySettings(); }}>Put the usual keys back</button>
  </details>;
}

export default function Settings({ onClose }: { onClose(): void }) {
  const [quality, setQuality] = useState(() => readPref<TierChoice>('quality', 'auto', (v): v is TierChoice => TIER_CHOICES.includes(v as TierChoice)));
  const save = (pref: Parameters<typeof writePref>[0]) => (on: boolean) => { writePref(pref, on); };
  return <Dialog title="Settings" testId="settings" onClose={onClose}>
    <label className="cl-field">Picture quality in 3D<select value={quality} onChange={(e) => { const v = e.target.value as TierChoice; setQuality(v); writePref('quality', v); notifySettings(); }}>{TIER_CHOICES.map((v) => <option key={v} value={v}>{QUALITY[v]}</option>)}</select></label>
    <Check name="Less motion" start={reducedMotion()} onChange={(on) => { writePref('motion', on); applyMotion(); }} />
    <Check name="Sound while driving" start={readPref('sound', false, isBool)} onChange={save('sound')} />
    {isPhone() && <Check name="Vibration" start={readPref('haptics', true, isBool)} onChange={save('haptics')} />}
    {isPhone() && <Check name="Draw up to 120 pictures a second (uses more battery)" start={readPref('phone120', false, isBool)} onChange={save('phone120')} />}
    <Keys />
    <p>These are kept in this browser only.</p>
  </Dialog>;
}
