// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R1.6: the committed datasets (docs/v2/r1/datasets/index.json, tools/r1/build_datasets.py): the reference results of the
 * fixed sets of routes, and the drives that exist both in the browser model and in Gazebo, each file with its size,
 * sha256 and evidence class; and the notebook that works out a summary again from the runs (pandas + matplotlib).
 */
import { Scroll } from '../design/Scroll';
import { Lost } from '../design/Lost';
import { REPO_BLOB_URL } from '../../site.config';
import { KIND, setName, SETS, useJson } from './sets';
import type { Family } from './spec';

const BASE = import.meta.env.BASE_URL;
const NOTEBOOK = 'docs/v2/r1/notebooks/analyse_experiment.ipynb';
const COLAB = `https://colab.research.google.com/github/${REPO_BLOB_URL.replace(/^https:\/\/github\.com\//, '')}${NOTEBOOK}`;

interface File { path: string; sha256: string; bytes: number; evidence: string; github: string; served?: string }
interface Dataset { id: string; kind: 'benchmark' | 'paired'; title: string; description: string; evidence: string; files: File[] }

/** In thousands of bytes, as on the page of a recording (arena/InspectPage.tsx). */
export const size = (n: number) => (n < 999_500 ? `${Math.max(1, Math.round(n / 1e3))} kB` : `${(n / 1e6).toFixed(1)} MB`);
const name = (f: File) => f.path.split('/').pop()!;

/** The drives that exist in both, in plain words; the index file holds the exact terms. */
const PAIRED: Record<string, { title: string; says: string; more?: [string, string] }> = {
  'paired-fetch-colour': { title: 'Fetch a coloured rod, all four', says: 'COCO’s own driver in the browser model, and Nav2 driving the same rounds in ROS 2. ROS 2 only drives here and picks nothing up, so compare the drives, not the whole rounds.' },
  'paired-fetch-rush-r5': { title: 'Deliver two things, rounds 1, 2, 3 and 6', says: 'The same again, for four deliveries. ROS 2 only drives here too.' },
  'paired-lab5-move': { title: 'Three ways of driving, four situations', says: '54 runs in ROS 2, and the same situations in the browser model. In Gazebo nobody could be bumped into, so read the notes before you compare the two.', more: ['The notes', 'docs/v2/M2_MOVE_COMPARISON.md'] },
};
const KIND_OF_FILE: Record<string, string> = { MODEL: 'browser model', STACK: 'ROS 2 in Gazebo' };

function Files({ files, words }: { files: File[]; words?: boolean }) {
  return <ul className="tl-files">{files.map((f) => <li key={f.path}><a href={f.served ? `${BASE}${f.served}` : f.github} download={f.served ? '' : undefined}>{name(f)}</a> <span className="tl-quiet">{size(f.bytes)}{words && `, ${KIND_OF_FILE[f.evidence] ?? f.evidence}`}</span></li>)}</ul>;
}

export function DatasetsTab() {
  const index = useJson<{ datasets: Dataset[] }>('r1/datasets.json');
  if (index === null) return <p className="rs-note" role="status">Loading the list of files…</p>;
  if (index === 'lost') return <Lost>The list of files did not load.</Lost>;
  const paired = index.datasets.filter((d) => d.kind === 'paired'), of = (d: Dataset) => /^bench-(.+)-([a-z]+)$/.exec(d.id)!;
  const place = (d: Dataset) => { const at = Object.keys(SETS).indexOf(of(d)[1]); return (at < 0 ? 99 : at) * 10 + ['planning', 'control', 'localisation', 'fulltask'].indexOf(of(d)[2]); };
  const sets = index.datasets.filter((d) => d.kind === 'benchmark').sort((a, b) => place(a) - place(b));
  /** Every file of the fixed sets comes from the browser model: then the heading says so once, otherwise each file does. */
  const model = sets.every((d) => d.files.every((f) => f.evidence === 'MODEL'));
  return <>
    <section className="rs-group" aria-labelledby="ds-paired">
      <h2 id="ds-paired">In the browser model and in ROS 2</h2>
      <ul className="tl-data">{paired.map((d) => { const w = PAIRED[d.id]; return <li key={d.id} data-dataset={d.id}>
        <h3>{w?.title ?? d.title}</h3><p>{w?.says ?? d.description}{w?.more && <> <a href={REPO_BLOB_URL + w.more[1]}>{w.more[0]}</a></>}</p><Files files={d.files} words /></li>; })}</ul>
    </section>
    <section className="rs-group" aria-labelledby="ds-sets">
      <h2 id="ds-sets">COCO’s own methods on the fixed sets{model && ', in the browser model'}</h2>
      <p>These files are from November 2026. The tests in their <code>summary.json</code> still counted rounding as a difference: they call the paths of A*, Dijkstra and D* Lite significantly different in length or cost, although they are equal. The runs are right, and if you run a set again, its tests are too.</p>
      <ul className="tl-data">{sets.map((d) => { const [, set, fam] = of(d), runs = /^(\d+) runs/.exec(d.description)?.[1]; return <li key={d.id} data-dataset={d.id}>
        <h3>{set === 'colour-fetch-4' ? 'Fetch by colour' : setName(set)}<small>{KIND[fam as Family].toLowerCase()}{runs && `, ${runs} runs`}</small></h3><Files files={d.files} words={!model} /></li>; })}</ul>
    </section>
    <section className="rs-group" aria-labelledby="ds-use">
      <h2 id="ds-use">Work with them</h2>
      <div className="tl-in">
        <p>A notebook reads one set of results with pandas, works out the summary again and draws it. It reads what you download from your own experiments too.</p>
        <p className="rs-buttons"><a className="cl-link" href={COLAB}>Open it in Colab</a><a className="cl-link" href={`${REPO_BLOB_URL}${NOTEBOOK}`}>Look at it first</a></p>
        <details className="rs-fold"><summary>Checksums, to be sure a file is the right one</summary><Scroll label="The checksums" className="tl-in"><table className="rs-table">
          <thead><tr><th scope="col">File</th><th scope="col">SHA-256</th></tr></thead>
          <tbody>{index.datasets.flatMap((d) => d.files).map((f) => <tr key={f.path}><td>{f.path}</td><td><code>{f.sha256}</code></td></tr>)}</tbody></table></Scroll></details>
      </div>
    </section>
  </>;
}
