// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R2.5: code in a link. The file (and what to run it on) is deflate-compressed into the URL
 * fragment, `#code=<base64url>`, so it never reaches a server (fragments are not sent). Past
 * LINK_LIMIT characters the link is refused with a clear message: download the .py instead.
 * Opening such a link only SHOWS the code; nothing runs until the reader presses
 * "Run this code" (ADR 0012).
 */
export const LINK_LIMIT = 64 * 1024;
export const LINK_VERSION = 1;
/** The most a code link may open into: a file of 256 KB is far less, and a deflate bomb (64 KB can open into 50 MB) stops here. */
export const MAX_JSON = 2 * 1024 * 1024;

export interface CodeLink { v: number; code: string; file: string; suite?: string; index?: number; template?: string; /** the method it is compared with */ with?: string }

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** The fragment for a file; throws past the limit (say so; offer the .py). */
export async function codeFragment(link: Omit<CodeLink, 'v'>): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ v: LINK_VERSION, ...link }));
  if (json.length > MAX_JSON) throw new Error(`This file is too large for a link; links carry at most ${MAX_JSON / 1024 / 1024} MB of code. Download the .py and share the file instead.`);
  const frag = `code=${b64url(await pipe(json, new CompressionStream('deflate-raw')))}`;
  if (frag.length > LINK_LIMIT) {
    throw new Error(`This file makes a ${Math.round(frag.length / 1024)} KB link; links carry at most ${LINK_LIMIT / 1024} KB. Download the .py and share the file instead.`);
  }
  return frag;
}

/** What a cut or changed code link says, whatever the decoder said (an empty message helps nobody). */
export const CODE_LINK_CUT = 'This code link is damaged or was cut. Copy the whole link.';
const TOO_LONG = 'This link is longer than COCO Lab accepts.';

/** A route's place in its set, as a link or a saved draft may name it: a whole number from 0 (its upper end is the set's). */
export const isRouteIndex = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** Inflate, refusing as soon as the output passes `max` bytes (as editor/level_link.ts does). */
async function inflateCapped(bytes: Uint8Array, max: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { await reader.cancel().catch(() => undefined); throw new Error(TOO_LONG); }
    chunks.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** Read `#code=...` (null when the fragment has none); throws on a damaged link, also on one that took a full stop or a bracket along when it was copied. */
export async function readCodeFragment(hash: string): Promise<CodeLink | null> {
  if (!/^#?code=/.test(hash)) return null;
  const m = /^#?code=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) throw new Error(CODE_LINK_CUT);
  if (m[1].length > LINK_LIMIT) throw new Error(TOO_LONG);
  let o: Partial<CodeLink>;
  try {
    o = JSON.parse(new TextDecoder().decode(await inflateCapped(unb64url(m[1]), MAX_JSON))) as Partial<CodeLink>;
  } catch (e) { throw new Error((e as Error)?.message === TOO_LONG ? TOO_LONG : CODE_LINK_CUT); }
  if (!o || o.v !== LINK_VERSION || typeof o.code !== 'string' || typeof o.file !== 'string') throw new Error('This code link is not one COCO Lab can read.');
  return { v: o.v, code: o.code, file: o.file.replace(/[^\w.-]/g, '_').slice(0, 64) || 'algorithm.py',
    suite: typeof o.suite === 'string' ? o.suite : undefined, index: Number.isInteger(o.index) ? o.index : undefined,
    template: typeof o.template === 'string' ? o.template : undefined, with: typeof o.with === 'string' ? o.with : undefined };
}
