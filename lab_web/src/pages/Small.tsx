// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: Privacy, with the button that clears what this browser keeps, and Licences. */
import { useEffect, useState } from 'react';
import { REPO_BLOB_URL as REPO } from '../../site.config';
import { clearPreferences } from '../prefs';
import './pages.css';

const BASE = import.meta.env.BASE_URL;

/** The offline copy: this site's own service worker and its files, nobody else's on the same address. */
async function clearOfflineFiles() {
  const scope = new URL(BASE, location.href), encoding = encodeURIComponent(scope.pathname);
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter((r) => r.scope === scope.href).map((r) => r.unregister()));
  }
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(`coco-build-${encoding}-`) || k.startsWith(`coco-static-${encoding}-`)).map((k) => caches.delete(k)));
  }
}

function Clear() {
  const [asked, setAsked] = useState(false), [said, setSaid] = useState('');
  const clear = () => {
    const removed = clearPreferences();
    setAsked(false);
    void clearOfflineFiles().then(() => setSaid(removed ? 'Cleared. The next page you open begins a new copy.' : 'The copy of the site is cleared. Use your browser’s settings to clear the rest.'))
      .catch(() => setSaid('That did not work completely. Use your browser’s settings to clear the rest.'));
  };
  return <>
    {asked ? <><p>This removes your progress, your best results, your settings and the code you wrote. You cannot undo it.</p>
      <p className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" onClick={clear}>Clear it now</button><button type="button" className="tl-plain" onClick={() => setAsked(false)}>Keep it</button></p></>
      : <p className="rs-buttons"><button type="button" className="cl-btn cl-btn--line" onClick={() => { setAsked(true); setSaid(''); }}>Clear what this browser keeps</button><span role="status">{said}</span></p>}
  </>;
}

export function Privacy() {
  useEffect(() => { document.title = 'Privacy · COCO Lab'; }, []);
  return <main className="rs pg" data-testid="privacy">
    <div className="rs-top"><h1>Privacy</h1><p>COCO Lab has no accounts, no cookies and no statistics about its visitors.</p></div>
    <section className="rs-group" aria-labelledby="pr-keep"><h2 id="pr-keep">What your browser keeps</h2><div>
      <p>Your settings, your best results, your progress in the book and the code you write, and a copy of this site so that it opens without a connection. All of it stays on this device.</p>
      <Clear />
    </div></section>
    <section className="rs-group" aria-labelledby="pr-others"><h2 id="pr-others">What others see</h2><div>
      <dl className="tl-facts">
        <div><dt>GitHub</dt><dd>GitHub serves this site. It <a href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection" rel="noopener">stores the IP address of every visitor</a> for security.</dd></div>
        <div><dt>Real ROS&nbsp;2</dt><dd>When you connect to it, your browser talks directly to the computer you name. Nothing goes through us.</dd></div>
        <div><dt>A problem you report</dt><dd>You see the text and can change it before you send it. It is then public on GitHub.</dd></div>
        <div><dt>A link you share</dt><dd>It holds the settings, answers or code that are needed to open it again. Whoever has the link can read them.</dd></div>
      </dl>
    </div></section>
  </main>;
}

/** Other people's work on this site, and its licence. The links lead to the licences themselves. */
export const OTHERS: readonly { what: string; for: string; licence: string; href: string }[] = [
  { what: 'Barlow', for: 'The letters you are reading.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/barlow.txt` },
  { what: 'Barlow Condensed', for: 'The name at the top, and large numbers.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/barlow-condensed.txt` },
  { what: 'IBM Plex Mono', for: 'The letters of code and of numbers a machine wrote.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/ibm-plex-mono.txt` },
  { what: 'Pyodide', for: 'Runs Python, and with it COCO’s model, in your browser.', licence: 'Mozilla Public License 2.0', href: 'https://github.com/pyodide/pyodide/blob/main/LICENSE' },
  { what: 'three.js', for: 'Draws everything in 3D.', licence: 'MIT', href: 'https://github.com/mrdoob/three.js/blob/dev/LICENSE' },
  { what: 'React', for: 'Puts the pages together.', licence: 'MIT', href: 'https://github.com/facebook/react/blob/main/LICENSE' },
  { what: 'CodeMirror', for: 'The editor for code.', licence: 'MIT', href: `${BASE}licenses/codemirror.txt` },
  // until the last of the older pages is gone
  { what: 'Outfit', for: 'Letters on the older pages.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/outfit.txt` },
  { what: 'Manrope', for: 'Letters on the older pages.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/manrope.txt` },
  { what: 'Chakra Petch', for: 'Letters on the older pages.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/chakra-petch.txt` },
  { what: 'Inter', for: 'Letters on the older pages.', licence: 'SIL Open Font License 1.1', href: `${BASE}licenses/inter.txt` },
  { what: 'Lucide', for: 'Signs on the older pages.', licence: 'ISC', href: `${BASE}licenses/lucide.txt` },
  { what: 'urdf-loader', for: 'Reads robot files on the Build page.', licence: 'Apache 2.0', href: `${BASE}licenses/urdf-loader.txt` },
];

export function Licences() {
  useEffect(() => { document.title = 'Licences · COCO Lab'; }, []);
  return <main className="rs pg" data-testid="licences">
    <div className="rs-top"><h1>Licences</h1><p>You may use, change and share COCO Lab. Its code has the <a href={`${REPO}LICENSE`}>Apache&nbsp;2.0 licence</a>. COCO itself and the worlds it drives in are Gautham Anil’s own work.</p></div>
    <section className="rs-group" aria-labelledby="li-others"><h2 id="li-others">By other people</h2>
      <ul className="rs-list">{OTHERS.map((o) => <li key={o.what}><a href={o.href}><span className="rs-q">{o.what}</span><span className="rs-says">{o.for} {o.licence}.</span></a></li>)}
        <li><a href={`${REPO}docs/v2/ASSETS.md`}><span className="rs-q">Pictures, sounds and 3D files</span><span className="rs-says">Where each one is from, with its licence and checksum.</span></a></li></ul>
    </section>
  </main>;
}
