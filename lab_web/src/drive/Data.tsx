// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the ROS 2 data (the ROS 2 button, or P): what each topic carries, the nodes, a plot and the log (G2.4). It shows a running
 * thing, so it is dark, COCO keeps driving beside it, and it never reaches STOP. One sentence says whose data it is.
 */
import { useState } from 'react';
import { DisplaysPanel, EchoPanel, GraphPanel, LiveGraphPanel, PlotPanel, type PanelsProps } from '../game/panels/Panels';
import { LEARN, type PanelId } from '../game/panels/learn';
import { saveBag } from '../ros/bag_saver';
import { formatLine, type LogLine } from '../ros/rosout';
import { stripText, truthGapText, type Strip } from '../ros/telemetry';

export type DataTab = PanelId | 'log';
const TABS: [DataTab, string][] = [['graph', 'Nodes'], ['echo', 'Topics'], ['plot', 'Plot'], ['log', 'Log'], ['displays', 'Layers']];
const LOG = 'In ROS 2 every program writes what it is doing to one shared log, the topic /rosout. These lines are written in that format from what happens to COCO here.';

export interface DataProps extends Omit<PanelsProps, 'tab' | 'onTab'> {
  tab: DataTab; onTab(t: DataTab): void;
  lines: LogLine[]; strip: Strip | null; gap: number | null;
  /** this world and the goal on its map, as a ROS 2 package */
  onPackage(): void;
}

function SaveRun() {
  const [says, setSays] = useState('A recording that ROS 2 tools can open. /cmd_vel in it is the speed COCO moved at');
  return <li><button type="button" data-testid="g2-save-bag" onClick={async () => {
    setSays('Saving');
    const r = await saveBag();
    setSays(r.ok ? `Saved as ${r.name}, ${(r.bytes / 1e6).toFixed(1)} MB` : `Not saved: ${r.why}`);
  }}>Save this run</button><span role="status" data-testid="g2-save-bag-status">{says}</span></li>;
}

export function Data(p: DataProps) {
  const { tab, live } = p;
  return <aside className="dr-data" data-testid="g2-panels" aria-label="ROS 2 data">
    <header>
      <div role="tablist" aria-label="ROS 2 data">{TABS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`g2-tab-${id}`} onClick={() => p.onTab(id)}>{name}</button>)}</div>
      <button type="button" className="cl-btn cl-btn--line dr-data-close" aria-label="Close the ROS 2 data" onClick={(e) => { p.onClose(); if (e.detail === 0) setTimeout(() => document.querySelector<HTMLElement>('.dr-ros')?.focus(), 0); /* (by keyboard: on to the button that opens it) */ }}>Close</button>
    </header>
    <div key={tab} className="dr-data-body" role="tabpanel" tabIndex={0}>{/* (each part begins at its top) */}
      <p data-testid={live ? 'r5-panel-tag-live' : 'g2-panel-tag'}>{live ? 'This comes from COCO’s ROS 2 software, running in Gazebo now.' : 'These are the model’s own messages, in the same format as in ROS 2. ROS 2 is not running.'}</p>
      {tab === 'displays' && <DisplaysPanel displays={p.displays} onDisplays={p.onDisplays} />}
      {tab === 'graph' && live && <LiveGraphPanel graph={live.graph} />}
      {tab === 'graph' && !live && p.info && <GraphPanel graph={p.info.graph} stats={p.stats} onEcho={p.onEcho} />}
      {tab === 'echo' && <EchoPanel {...p} tab="echo" onTab={p.onTab} />}
      {tab === 'plot' && <PlotPanel recorder={p.recorder} frame={p.frame} info={p.info} />}
      {tab === 'log' && <>
        <p className="dr-mono" data-testid="g2-telemetry">{p.strip ? stripText(p.strip) + (live ? truthGapText(p.gap) : '') : 'No data yet'}</p>
        <div role="log" data-testid="g2-rosout"><ol className="dr-log">{p.lines.length ? p.lines.slice(-60).reverse().map((l, k) => <li key={`${l.tick}-${k}`} data-level={l.level}>{formatLine(l)}</li>) : <li>Nothing has happened yet. Drive a little.</li>}</ol></div>
      </>}
      <ul className="dr-take">
        {!live && <SaveRun />}
        <li><button type="button" data-testid="r5-menu-package" onClick={p.onPackage}>Download this world</button><span>With your goal, for a computer that has ROS 2</span></li>
      </ul>
      <details><summary data-testid="g2-learn">What is this?</summary><p data-testid="g2-learn-text">{tab === 'log' ? LOG : live && LEARN[tab].live || LEARN[tab].text}</p></details>
    </div>
  </aside>;
}
