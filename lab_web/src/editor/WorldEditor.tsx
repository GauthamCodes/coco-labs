// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * R5.5: the world editor (Research): a floor plan on paper. Place, move, turn and remove COCO Lab's kit pieces
 * on a 0.5 m grid, set the start and the goals, undo and redo. The Python reader checks the level live
 * (coco_lab.level_check in a worker: the World Spec validator's own words, COCO fitting at the start, each
 * goal reachable), and the level can be played (Free drive), used in an experiment (R1's planners on it),
 * downloaded as a ROS 2 package (R5.4) and shared as a link. MODEL only: nothing here runs ROS 2.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ArenaClient } from '../arena/client';
import { ALARM, css, FIELD, OTHER, DARK } from '../design/brush';
import { why } from '../design/Lost';
import { saveBytes, zipFiles } from '../workbench/exports';
import { onPhone } from '../workbench/useExperiment';
import { pieceName, wrongInWords, wrongPiece } from './words';
import { LEVEL_TEMPLATES, levelTemplate } from './templates';
import { encodeLevel, levelFromHash } from './level_link';
import { MAX_GOALS, MAX_PIECES, MAX_TITLE, PIECES, SNAP, History, addDoor, asLevel, addGoal, addSolid, addWall, doorRect, levelId, move, newLevel, pieceRect, remove, removeGoal, resize, rotate, setStart, snap, toSpec, turnStart, type Level, type Piece, type Rect } from './model';

const BASE = import.meta.env.BASE_URL;
type Tool = 'select' | 'erase' | 'start' | 'goal' | (typeof PIECES)[number];
type Point = [number, number];
interface Check { ok: boolean; errors: string[]; goals: { goal: Point; reachable: boolean; path_m: number | null }[]; spec?: Record<string, unknown> }
interface Checked extends Check { of: Level }
interface Run { planner: string; goal: number; status: string; path_m: number | null; squares: number | null }
interface Depot { robot: unknown; arena: unknown }

/** Each piece as the plan draws it: the key to the plan is on its own button. */
const SIGN: Partial<Record<Tool, ReactNode>> = {
  wall: <path d="M1 7.500h18v5H1z" fill="currentColor" stroke="none" />,
  door: <path d="M1 7.500h5v5H1zM14 7.500h5v5h-5z" fill="currentColor" stroke="none" />,
  rack: <path d="M1.500 4.500h17v11h-17zl17 11m0-11l-17 11" />,
  bench: <path d="M1.500 5.500h17v9h-17zM1.500 11.500h17" />,
  pallet: <path d="M2.500 3.500h15v13h-15zM6.250 3.500v13M10 3.500v13M13.750 3.500v13" />,
  box: <path d="M3.500 3.500h13v13h-13z" fill="currentColor" fillOpacity=".45" />,
  start: <path d="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM10 10h7" />,
  goal: <circle className="ed-goal" cx="10" cy="10" r="7" />,
};
const TOOLS: [Tool, string][][] = [
  [['wall', 'Wall'], ['door', 'Door'], ['rack', 'Rack'], ['bench', 'Bench'], ['pallet', 'Pallet'], ['box', 'Box']],
  [['start', 'Start'], ['goal', 'Goal'], ['select', 'Move'], ['erase', 'Remove']],
];
const HOW: Record<Tool, string> = {
  wall: 'Drag to draw a wall, or press where it starts and then where it ends.',
  door: 'Press a wall to put a door in it.',
  rack: 'Press where the rack should stand.', bench: 'Press where the bench should stand.', pallet: 'Press where the pallet should stand.', box: 'Press where the box should stand.',
  start: 'Press where COCO starts. Turn changes which way it looks.',
  goal: 'Press where COCO should go. You can add several goals.',
  select: 'Press a piece to choose it, then drag it to its place.',
  erase: 'Press a piece or a goal to remove it.',
};

const EDGE = 34, ROOM = 12;   // px: the metres along two edges, and a little room along the others
const AISLE = 1.2;            // m: the free floor a rack needs on its open side (toSpec)
const { ink: INK, quiet: QUIET, known: BLUE } = DARK, RULE = css(DARK.blocked), FAINT = css(DARK.near);

const LOST = 'The drawing in this link did not open. The link is incomplete, or it was changed. Copy all of it and try again.';

/** The plan: the floor with its metres, the pieces in a drawing's own signs, COCO at its real size, the goals with their numbers. */
function drawPlan(c: HTMLCanvasElement, l: Level, scale: number, o: { chosen: string | null; wrong: string | null; ghost: [Point, Point] | null; first: Point | null; lost: (g: Point) => boolean }) {
  const dpr = window.devicePixelRatio || 1, W = l.w * scale + EDGE + ROOM, H = l.h * scale + EDGE + ROOM, g = c.getContext('2d')!;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = `${W}px`; c.style.height = `${H}px`;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = (x: number) => EDGE + x * scale, Y = (y: number) => ROOM + (l.h - y) * scale;
  const line = (x0: number, y0: number, x1: number, y1: number) => { g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); };
  const stroke = (colour: string, width: number, path: () => void) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); path(); g.stroke(); };
  g.fillStyle = FIELD; g.fillRect(X(0), Y(l.h), l.w * scale, l.h * scale);
  stroke(FAINT, 1, () => { for (let x = SNAP; x < l.w; x += 2 * SNAP) line(x, 0, x, l.h); for (let y = SNAP; y < l.h; y += 2 * SNAP) line(0, y, l.w, y); });
  stroke(RULE, 1, () => { for (let x = 1; x < l.w; x++) line(x, 0, x, l.h); for (let y = 1; y < l.h; y++) line(0, y, l.w, y); });
  // the metres, along the bottom and the left
  const every = scale * 2 >= 44 ? 2 : scale * 5 >= 44 ? 5 : 10;
  g.fillStyle = QUIET; g.font = '400 14px Barlow, Arial, sans-serif'; g.textBaseline = 'middle';
  g.textAlign = 'center';
  for (let x = 0; x <= l.w; x += every) { const m = x + every > l.w && x > 0 ? `${x} m` : String(x); g.fillText(m, Math.min(X(x), W - g.measureText(m).width / 2 - 1), Y(0) + 20); }
  g.textAlign = 'right'; for (let y = every; y <= l.h; y += every) g.fillText(String(y), X(0) - 12, Y(y));
  const doors = l.pieces.filter((p): p is Extract<Piece, { kind: 'door' }> => p.kind === 'door');
  for (const p of l.pieces) {
    const r = pieceRect(p);
    if (!r) continue;
    const [x0, y0, x1, y1] = r, x = X(x0), y = Y(y1), w = (x1 - x0) * scale, h = (y1 - y0) * scale;
    if (p.kind === 'wall') {
      g.fillStyle = INK; g.fillRect(x, y, w, h);
      for (const d of doors) {   // the opening
        if (d.wall !== p.id) continue;
        g.fillStyle = FIELD;
        if (p.from[1] === p.to[1]) g.fillRect(X(p.from[0] + d.at - d.width / 2), y - 1, d.width * scale, h + 2);
        else g.fillRect(x - 1, Y(p.from[1] + d.at + d.width / 2), w + 2, d.width * scale);
      }
    } else {
      g.fillStyle = p.kind === 'box' ? OTHER : p.kind === 'rack' ? RULE : FAINT; g.fillRect(x, y, w, h);
      const wide = w >= h, along = (n: number, f: (t: number) => void) => { for (let i = 1; i < n; i++) f(i / n); };
      stroke(QUIET, 1, () => {
        if (p.kind === 'rack') { g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); }
        if (p.kind === 'bench') { if (wide) { g.moveTo(x, y + h * .68); g.lineTo(x + w, y + h * .68); } else { g.moveTo(x + w * .68, y); g.lineTo(x + w * .68, y + h); } }
        if (p.kind === 'pallet') along(5, (t) => { if (wide) { g.moveTo(x + t * w, y); g.lineTo(x + t * w, y + h); } else { g.moveTo(x, y + t * h); g.lineTo(x + w, y + t * h); } });
      });
      stroke(INK, 1.5, () => g.rect(x, y, w, h));
    }
    if (p.id !== o.chosen && p.id !== o.wrong) continue;
    const colour = p.id === o.wrong ? ALARM : BLUE;
    if (p.kind === 'rack') {   // the floor it keeps free on its open side
      g.setLineDash([5, 5]);
      for (const side of p.aisles ?? []) stroke(colour, 1.5, () => (side === '+y' ? g.rect(x, y - AISLE * scale, w, AISLE * scale) : side === '-y' ? g.rect(x, y + h, w, AISLE * scale)
        : side === '+x' ? g.rect(x + w, y, AISLE * scale, h) : g.rect(x - AISLE * scale, y, AISLE * scale, h)));
      g.setLineDash([]);
    }
    stroke(colour, 3, () => g.rect(x - 5, y - 5, w + 10, h + 10));
  }
  for (const d of doors) {   // a chosen door, or the one a refusal is about: its opening
    const r = d.id === o.chosen || d.id === o.wrong ? doorRect(l.pieces, d) : null;
    if (r) stroke(d.id === o.wrong ? ALARM : BLUE, 3, () => g.rect(X(r[0]) - 5, Y(r[3]) - 5, (r[2] - r[0]) * scale + 10, (r[3] - r[1]) * scale + 10));
  }
  stroke(INK, 5, () => g.rect(X(0), Y(l.h), l.w * scale, l.h * scale));
  if (o.first) stroke(BLUE, 3, () => g.arc(X(o.first![0]), Y(o.first![1]), 6, 0, 2 * Math.PI));
  if (o.ghost) { const [a, b] = o.ghost; g.setLineDash([8, 6]); stroke(BLUE, 4, () => line(a[0], a[1], b[0], b[1])); g.setLineDash([]); }
  const s = l.start, r = .22 * scale;   // COCO, as wide as it is
  g.fillStyle = FIELD; g.beginPath(); g.arc(X(s.x), Y(s.y), r, 0, 2 * Math.PI); g.fill();
  stroke(INK, 2.5, () => { g.arc(X(s.x), Y(s.y), r, 0, 2 * Math.PI); line(s.x, s.y, s.x + .42 * Math.cos(s.theta), s.y + .42 * Math.sin(s.theta)); });
  g.textAlign = 'center'; g.font = '600 14px Barlow, Arial, sans-serif';
  l.goals.forEach((p, k) => {
    g.fillStyle = FIELD; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 12, 0, 2 * Math.PI); g.fill();   // a ring, as on every map
    stroke(o.lost(p) ? ALARM : BLUE, 3, () => g.arc(X(p[0]), Y(p[1]), 12, 0, 2 * Math.PI));
    g.fillStyle = INK; g.fillText(String(k + 1), X(p[0]), Y(p[1]) + .5);
  });
}

/** Width or depth: taken when the field is left or Enter is pressed, and at once for a step up or down. */
function Metres({ label, value, set }: { label: string; value: number; set: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => { const v = parseFloat(text ?? ''); if (Number.isFinite(v)) set(v); setText(null); };
  return <label className="cl-field">{label}<input type="number" step={SNAP} min={4} max={60} value={text ?? value} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') done(); }}
    onChange={(e) => { const v = Number(e.target.value); if (Math.abs(v - value) === SNAP) { set(v); setText(null); } else setText(e.target.value); }} /></label>;
}

export function WorldEditor() {
  const hist = useRef(new History(newLevel()));
  const [level, setLevel] = useState<Level>(hist.current.now);
  const [tool, setTool] = useState<Tool>('wall');
  const [sel, setSel] = useState<string | null>(null);
  const [check, setCheck] = useState<Checked | null>(null);
  const [ready, setReady] = useState(false), [hint, setHint] = useState(''), [status, setStatus] = useState(''), [wrong, setWrong] = useState('');
  const [exp, setExp] = useState<Run[] | null>(null);
  const depot = useRef<Depot | null>(null);
  const client = useRef<ArenaClient | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ from: Point; pointer: number; id?: string; /** where the plan was on the screen when the finger came down */ box: DOMRect; scrolled: number } | null>(null);
  const [preview, setPreview] = useState<Level | null>(null);
  const [ghost, setGhost] = useState<[Point, Point] | null>(null), [first, setFirst] = useState<Point | null>(null);

  const show = () => { setLevel(hist.current.now); setHint(''); setStatus(''); setExp(null); };
  const apply = useCallback((next: Level | null, why?: string) => {
    if (hist.current.push(next)) show();
    else if (why) setHint(why);
  }, []);
  /** A new piece is chosen at once, so that Turn and the arrow keys work on it. */
  const add = (next: Level | null, why?: string) => {
    apply(next, why);
    const last = next && next.pieces.length > level.pieces.length ? next.pieces[next.pieces.length - 1] : null;
    if (last && last.kind !== 'door') setSel(last.id);
  };
  const undo = () => { if (hist.current.undo()) show(); };
  const redo = () => { if (hist.current.redo()) show(); };
  const choose = (t: Tool) => { setTool(t); setSel(null); setFirst(null); setGhost(null); setHint(''); };

  // the Depot's robot and arena blocks; a level from the link; one worker for checks, experiments, packages
  useEffect(() => {
    void (async () => {
      const d = await (await fetch(`${BASE}generated/arena/coco_depot_v1.json`)).json() as Depot;
      depot.current = { robot: d.robot, arena: d.arena };
      const fromLink = await levelFromHash(window.location.hash).catch(() => null);
      const linked = asLevel(fromLink?.editor);           // untrusted: checked field by field, else ignored
      if (linked) { hist.current = new History(linked); setLevel(hist.current.now); }
      else if (/(?:^#|&)level=/.test(window.location.hash)) setHint(LOST);   // a drawing in the link that did not open: said above the empty room
      client.current = new ArenaClient({}, { hashVersion: 3 });
      await client.current.whenReady();
      setReady(true);
    })().catch((e) => setWrong(`The editor could not start. ${why(e)}`));
    return () => client.current?.close();
  }, []);

  const spec = useMemo(() => (depot.current ? toSpec(level, depot.current, { trim: true }) : null), [level, ready]);   // eslint-disable-line react-hooks/exhaustive-deps

  // the live check, a moment after each edit. It counts for the floor it was made for: a new name needs no new check, anything else does.
  const { pieces, goals, start, w, h } = level;
  const now = check && check.of.pieces === pieces && check.of.goals === goals && check.of.start === start && check.of.w === w && check.of.h === h ? check : null;
  useEffect(() => {
    if (!spec || !client.current || !ready) return;
    let live = true;
    const t = setTimeout(() => {
      void client.current!.game<Check | { error: string }>('level_check', { spec, goals })
        .then((r) => { if (live) setCheck({ ...('error' in r && typeof r.error === 'string' ? { ok: false, errors: [r.error], goals: [] } : r as Check), of: level }); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [pieces, goals, start, w, h, ready]);   // eslint-disable-line react-hooks/exhaustive-deps
  const checked = (g: Point) => check?.goals.find((c) => c.goal[0] === g[0] && c.goal[1] === g[1]);

  // drawing: as large as the page gives it room
  const drawn = preview ?? level;
  const [room, setRoom] = useState(0), scale = useRef(40);
  useEffect(() => {
    const el = sheet.current!, look = () => setRoom(el.clientWidth);
    look();
    const size = new ResizeObserver(look);
    size.observe(el);
    void document.fonts?.load('600 14px Barlow').then(() => setRoom((r) => r + .01));
    return () => size.disconnect();
  }, []);
  useEffect(() => {
    if (!canvas.current || room < 40) return;
    const tall = window.innerHeight < 480 ? window.innerHeight * .8 : Math.max(280, Math.min(680, window.innerHeight * .62));
    scale.current = Math.max(4, Math.min(90, (Math.floor(room) - EDGE - ROOM) / drawn.w, (tall - EDGE - ROOM) / drawn.h));
    canvas.current.dataset.metre = String(scale.current);
    drawPlan(canvas.current, drawn, scale.current, { chosen: sel, wrong: now && wrongPiece(now.errors), ghost, first, lost: (g) => checked(g)?.reachable === false });
  }, [drawn, sel, ghost, first, check, now, room]);   // eslint-disable-line react-hooks/exhaustive-deps

  /** The place under a pointer. The plan may move on the page while a finger is on it (a shorter sentence above it): what counts is where it was when the finger came down (v8.0.1). */
  const at = (e: PointerEvent): Point => { const now = canvas.current!.getBoundingClientRect(), d = drag.current, r = d ? { left: d.box.left, top: d.box.top + d.scrolled - window.scrollY } : now; return [(e.clientX - r.left - EDGE) / scale.current, h - (e.clientY - r.top - ROOM) / scale.current]; };
  const near = 6 / scale.current;   // a thin wall can be pressed a little beside it
  const within = (r: Rect | null, p: Point) => !!r && p[0] >= r[0] - near && p[0] <= r[2] + near && p[1] >= r[1] - near && p[1] <= r[3] + near;
  /** The piece under a press; with `doorsFirst` (Remove), a door's opening comes before the wall it is in. */
  const hit = (p: Point, doorsFirst = false) => (doorsFirst ? [...pieces].reverse().find((q) => q.kind === 'door' && within(doorRect(pieces, q), p)) : undefined)
    ?? [...pieces].reverse().find((q) => within(pieceRect(q), p));
  /** Why nothing more can be added: a link holds MAX_GOALS goals and MAX_PIECES pieces. */
  const full = (t: Tool) => (t === 'goal' ? goals.length >= MAX_GOALS && `A floor holds ${MAX_GOALS} goals at most, so that its link still opens.`
    : (PIECES as string[]).includes(t) && pieces.length >= MAX_PIECES && `A floor holds ${MAX_PIECES} pieces at most, so that its link still opens.`) || '';

  const stopDrag = () => { drag.current = null; setGhost(null); setPreview(null); };
  const inside = ([x, y]: Point) => x >= 0 && x <= w && y >= 0 && y <= h;
  const place = (p: Point) => {
    if (tool === 'door') return addDoor(level, p);
    if (tool === 'start') return setStart(level, p);
    if (tool === 'goal') return addGoal(level, p);
    if (tool === 'select' || tool === 'erase' || tool === 'wall') return null;
    return addSolid(level, tool, p);
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current || e.button !== 0) return;
    const p = at(e);
    if (!inside(p)) return;
    if (full(tool)) { setHint(full(tool)); return; }
    if (tool === 'erase') {
      const piece = hit(p, true);
      if (piece) apply(remove(level, piece.id));
      else {
        const k = goals.findIndex((g) => Math.hypot(g[0] - p[0], g[1] - p[1]) < Math.max(.4, 16 / scale.current));
        if (k >= 0) apply(removeGoal(level, k));
      }
      return;
    }
    const id = tool === 'select' ? hit(p)?.id : undefined;
    if (tool === 'select') setSel(id ?? null);
    drag.current = { from: p, id, pointer: e.pointerId, box: canvas.current!.getBoundingClientRect(), scrolled: window.scrollY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setPreview(place(p));
  };
  const moveP = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current, p = at(e);
    if (!d) { if (first && inside(p)) setGhost([first, p]); return; }
    if (d.pointer !== e.pointerId) return;
    if (!inside(p)) { setGhost(null); setPreview(null); return; }
    if (tool === 'wall') setGhost([first ?? d.from, p]);
    else if (d.id) setPreview(move(level, d.id, p[0] - d.from[0], p[1] - d.from[1]));
    else setPreview(place(p));
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const p = at(e);
    stopDrag();
    if (!inside(p)) return;
    if (tool === 'wall') {
      const dragged = Math.max(Math.abs(p[0] - d.from[0]), Math.abs(p[1] - d.from[1])) >= SNAP / 2;
      const wall = dragged ? addWall(level, d.from, p) : first && addWall(level, first, p);   // drawn in one go, or from one press to the next
      if (wall) { add(wall); setFirst(null); } else { setSel(null); setFirst([snap(p[0]), snap(p[1])]); setHint('Now press where the wall ends.'); }
    } else if (tool === 'select') {
      const dx = p[0] - d.from[0], dy = p[1] - d.from[1];
      if (d.id && (Math.abs(dx) >= SNAP / 2 || Math.abs(dy) >= SNAP / 2)) apply(move(level, d.id, dx, dy));
    } else add(place(p), 'A door needs a wall, and some room to the wall’s ends.');
  };
  const turn = () => apply(sel ? rotate(level, sel) : turnStart(level));
  /** Without a mouse: Enter puts the piece in the middle of the floor, the arrow keys take it to its place. */
  const inMiddle = () => {
    if (full(tool)) return setHint(full(tool));
    const c: Point = [snap(w / 2), snap(h / 2)], wall = pieces.find((p) => p.id === sel && p.kind === 'wall') ?? [...pieces].reverse().find((p) => p.kind === 'wall');
    if (tool === 'wall') return add(addWall(level, [c[0] - 1.5, c[1]], [c[0] + 1.5, c[1]]));
    if (tool === 'door') return add(wall?.kind === 'wall' ? addDoor(level, [(wall.from[0] + wall.to[0]) / 2, (wall.from[1] + wall.to[1]) / 2]) : null, 'A door needs a wall, and some room to the wall’s ends.');
    add(place(c));
  };
  const nudge = (dx: number, dy: number) => {
    if (sel) return move(level, sel, dx, dy);
    const last = goals[goals.length - 1], from: Point | null = tool === 'start' ? [start.x, start.y] : tool === 'goal' && last ? last : null, to: Point = [(from?.[0] ?? 0) + dx, (from?.[1] ?? 0) + dy];
    if (!from || !inside(to)) return null;
    return tool === 'start' ? setStart(level, to) : { ...level, goals: [...goals.slice(0, -1), to] };
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-SNAP, 0], ArrowRight: [SNAP, 0], ArrowUp: [0, SNAP], ArrowDown: [0, -SNAP] }[e.key], ctrl = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (ctrl && key === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (ctrl && key === 'y') { e.preventDefault(); redo(); }
    else if (step) { const next = nudge(step[0], step[1]); if (next) { e.preventDefault(); apply(next); } }
    else if (key === 'enter' || key === ' ') { e.preventDefault(); inMiddle(); }
    else if (key === 'delete' || key === 'backspace') { if (sel) { apply(remove(level, sel)); setSel(null); } }
    else if (key === 'escape') { setFirst(null); setGhost(null); setSel(null); setHint(''); }
    else if (key === 'r' && !ctrl) turn();
  };

  // the level as the reader lowered it (boxes, elevation): what Play's world look and the experiments read
  const lowered = now?.ok && now.spec && spec ? { ...now.spec, id: spec.id, title: spec.title } : null;
  const link = async (view: 'play' | 'editor') => {
    if (!spec) return '';
    const token = await encodeLevel({ spec: lowered ?? spec, goals, editor: level });
    const q = view === 'play' ? '?view=play&game=free' : '?view=workbench&tab=editor';
    return `${window.location.origin}${BASE}${q}#level=${token}`;
  };
  const play = async () => { window.open(await link('play'), '_blank', 'noopener'); };
  const share = async () => {
    const u = await link('editor'), copied = await (navigator.clipboard?.writeText(u) ?? Promise.reject()).then(() => true, () => false);
    if (!copied) window.history.replaceState(null, '', u);
    setStatus(copied ? 'Copied. The link holds the whole floor.' : 'The link is now this page’s address. Copy it from there.');
  };
  const download = async () => {
    if (!spec || !client.current) return;
    if (!goals.length) { setStatus('Add a goal first: the package needs somewhere to send COCO.'); return; }
    setStatus('Building the ROS 2 package…');
    const templatesJson = await (await fetch(`${BASE}generated/levels/templates.json`)).text();
    const res = await client.current.game<Record<string, string> | { error: string }>('level_package', { spec, goals, scenario: 'editor_goals', templates_json: templatesJson });
    if ('error' in res && typeof res.error === 'string') { setStatus(`The package could not be built: ${res.error}`); return; }
    const files = Object.fromEntries(Object.entries(res as Record<string, string>).map(([k, v]) => [k, Uint8Array.from(atob(v), (c) => c.charCodeAt(0))]));
    const name = Object.keys(files)[0]?.split('/')[0] ?? 'coco_level';
    saveBytes(`${name}.zip`, zipFiles(files));
    setStatus(`Downloaded ${name}.zip. Its README has the commands.`);
  };
  const experiment = async () => {
    if (!lowered || !client.current) return;
    if (!goals.length) { setStatus('Add a goal first.'); return; }
    setStatus('A* and Dijkstra are looking for a way…'); setExp(null);
    const world = levelId(level), specJson = JSON.stringify(lowered);
    const eSpec = JSON.stringify({ schema: 'coco.experiment.v1', world, family: 'planning', seed: 1, algorithms: [{ name: 'astar' }, { name: 'dijkstra' }],
      scenarios: { kind: 'inline', scenarios: goals.map((g, k) => ({ id: `goal_${k + 1}`, seed: 1, start: [start.x, start.y, start.theta], goal: g })) } });
    try {
      const p = await client.current.experiment<{ n_runs: number }>('plan', eSpec, world, undefined, specJson);
      const n = p.n_runs;                                                         // the plan's run count
      const recs = await client.current.experiment<{ name: string; scenario_index: number; status: string; metrics: Record<string, number | null> }[]>('run', eSpec, world, [...Array(n).keys()], specJson);
      if (hist.current.now.pieces !== pieces || hist.current.now.goals !== goals || hist.current.now.start !== start) return;   // the floor has changed since
      setExp(recs.map((r) => ({ planner: r.name === 'astar' ? 'A*' : 'Dijkstra', goal: r.scenario_index + 1, status: r.status, path_m: r.metrics.path_length_m ?? null, squares: r.metrics.expansions ?? null }))
        .sort((a, b) => a.goal - b.goal));
      setStatus('');
    } catch (e) { setStatus(`That did not work. ${why(e)}`); }
  };

  const verdict = wrong || (!now ? 'Checking the floor…' : !now.ok ? wrongInWords(level, now.errors) : !goals.length ? 'The start is clear, so you can drive in it. Add a goal to compare two searches.'
    : `COCO can get to ${goals.length === 1 ? 'the goal' : goals.length === 2 ? 'both goals' : `all ${goals.length} goals`}.`);
  const waits = !now && !!check?.ok;   // a moment only: the button keeps its place and colour
  const chosen = sel && pieces.some((p) => p.id === sel) ? pieceName(level, sel) : null;
  const door = !!chosen && pieces.some((p) => p.id === sel && p.kind === 'door');   // it moves and turns with its wall
  const how = hint || (!chosen ? HOW[tool] : door ? `${chosen} is chosen. ${onPhone() ? 'Remove takes it away.' : 'Delete removes it.'} It moves with its wall.` : tool !== 'select' ? `${chosen} is in place. Turn it, or add another.` : `${chosen} is chosen. ${onPhone() ? 'Drag it to its place.' : 'Drag it or use the arrow keys. R turns it, Delete removes it.'}`);
  return <section className="ed" data-testid="r5-editor" aria-label="World editor">
    <p className="ed-from" role="group" aria-label="Start from a drawing">Start from {LEVEL_TEMPLATES.map((t, i) => <span key={t}>{i ? (i === LEVEL_TEMPLATES.length - 1 ? ' or ' : ', ') : ''}<button type="button" className="tl-plain" onClick={() => {
      stopDrag(); setSel(null); setFirst(null); apply(levelTemplate(t));
    }}>{t === 'Empty room' ? 'an empty room' : `a ${t.toLowerCase()}`}</button></span>)}.</p>
    <div className="ed-tools" role="group" aria-label="Tools">
      {TOOLS.map((group, i) => <div key={i}>{group.map(([t, label]) => <button key={t} type="button" aria-pressed={tool === t} data-testid={`r5-tool-${t}`} onClick={() => choose(t)}>
        {SIGN[t] && <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">{SIGN[t]}</svg>}{label}</button>)}</div>)}
      <div>
        <button type="button" onClick={turn} disabled={door || (!chosen && tool !== 'start')} data-testid="r5-rotate">Turn</button>
        <button type="button" onClick={undo} disabled={!hist.current.canUndo} data-testid="r5-undo">Undo</button>
        <button type="button" onClick={redo} disabled={!hist.current.canRedo} data-testid="r5-redo">Redo</button>
      </div>
    </div>
    <p className="ed-how" role="status" data-testid="r5-how">{how}</p>
    <div className="ed-sheet" ref={sheet}><canvas ref={canvas} tabIndex={0} onKeyDown={onKey} onPointerDown={down} onPointerMove={moveP} onPointerUp={up} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}
      onPointerLeave={() => { if (!drag.current) setGhost(null); }} data-testid="r5-canvas" data-tool={tool} role="application"
      aria-label={`The floor from above, ${w} by ${h} m, with ${pieces.length} pieces and ${goals.length} goals. Enter puts the piece you picked in the middle, the arrow keys move it, R turns it, Delete removes it, Ctrl+Z undoes. All pieces are listed further down.`} /></div>

    <div className="tl-run ed-run">
      <p className="ed-verdict" role="status" data-testid="r5-check" data-ok={now ? now.ok : undefined}>{verdict}{wrong && <> <button type="button" className="tl-plain" onClick={() => window.location.reload()}>Try again</button></>}</p>
      <button type="button" className={`cl-btn${waits ? ' ed-waits' : ''}`} data-testid="r5-play" onClick={() => void play()} disabled={!now?.ok}>Drive in it</button>
      <p className="rs-note ed-tab">It opens in a new tab.</p>
    </div>

    <div className="ed-more">
      <div className="ed-size">
        <label className="cl-field">Name<input data-testid="r5-title" maxLength={MAX_TITLE} value={level.title} onChange={(e) => apply({ ...level, title: e.target.value })} /></label>
        <Metres label="Width (m)" value={w} set={(v) => apply(resize(level, v, h))} />
        <Metres label="Depth (m)" value={h} set={(v) => apply(resize(level, w, v))} />
      </div>
      {goals.length > 0 && <ol className="ed-list" data-testid="r5-goals" aria-label="Goals">{goals.map((g, k) => { const c = checked(g); return <li key={k}><span><b>Goal {k + 1}</b> {c ? (c.reachable ? `${(c.path_m ?? 0) < .5 ? 'less than 1' : `about ${Math.round(c.path_m ?? 0)}`} m to drive` : 'can’t be reached') : ''}</span>
        <button type="button" className="tl-plain" aria-label={`Remove goal ${k + 1}`} onClick={() => apply(removeGoal(level, k))}>Remove</button></li>; })}</ol>}
      <div className="ed-do">
        <button type="button" className="cl-btn cl-btn--line" data-testid="r5-experiment" onClick={() => void experiment()} disabled={!now?.ok}>Compare A* and Dijkstra on it</button>
        <button type="button" className="cl-btn cl-btn--line" data-testid="r5-package" onClick={() => void download()} disabled={!now?.ok}>Download it for ROS 2</button>
        <button type="button" className="cl-btn cl-btn--line" data-testid="r5-share" onClick={() => void share()}>Copy a link to it</button>
        <p className="rs-note" role="status" data-testid="r5-status">{status}</p>
      </div>
      {exp && <table className="rs-table" data-testid="r5-exp"><thead><tr><th scope="col">To goal</th><th scope="col">Method</th><th scope="col">Path</th><th scope="col">Squares checked</th></tr></thead>
        <tbody>{exp.map((r, i) => <tr key={i}><td>{r.goal}</td><td>{r.planner}</td><td>{r.path_m === null ? r.status.replaceAll('_', ' ') : `${r.path_m.toFixed(2)} m`}</td><td>{r.squares?.toLocaleString('en-US')}</td></tr>)}</tbody></table>}
      {pieces.length > 0 && <details className="rs-fold"><summary>All pieces ({pieces.length})</summary><ul className="ed-list r5-ed-list">{pieces.map((p) => <li key={p.id}>
        <button type="button" className="tl-plain" aria-pressed={sel === p.id} onClick={() => { choose('select'); setSel(p.id); }}>{pieceName(level, p.id)}</button>
        <button type="button" className="tl-plain" aria-label={`Remove ${pieceName(level, p.id)}`} onClick={() => { apply(remove(level, p.id)); setSel(null); }}>Remove</button></li>)}</ul></details>}
    </div>
  </section>;
}
