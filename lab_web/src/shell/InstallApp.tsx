// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Help's answer to "Can I put it on my home screen?": the browser's own question where it has one, or how to do it by hand. */
import { useState } from 'react';
import { installOffer, installed, useInstall } from '../offline/install';

export function InstallApp() {
  useInstall();
  const [byHand, setByHand] = useState(false);
  if (installed()) return <p>Yes, and it already is: this is the installed app. Driving, building and the book also work without a connection.</p>;
  const offer = installOffer();
  return <p>Yes. Then it opens like an app, and driving, building and the book also work without a connection. {offer && !byHand
    ? <button type="button" className="tl-plain" onClick={() => { void offer.prompt().catch(() => setByHand(true)); }}>Install COCO Lab</button>
    : 'In your browser’s menu, choose Install or Add to Home Screen. Safari on an iPhone has it under Share.'}</p>;
}
