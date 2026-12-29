// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.3: a small, strict XML reader for URDF files (untrusted input). It keeps line numbers (for clear
 * errors), and it refuses what a URDF never needs: a DOCTYPE or ENTITY declaration (no external entity
 * can ever be resolved), processing instructions other than the XML declaration, and unbalanced tags.
 * Entities are only the five predefined ones and numeric references. Pure; no DOM.
 */

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  /** 1-based line of the opening tag */
  line: number;
  /** offsets of the whole element in the source: [start, end) */
  start: number;
  end: number;
  text: string;
}

export class XmlError extends Error {
  constructor(message: string, readonly line: number) { super(`line ${line}: ${message}`); }
}

const ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
function decode(s: string, line: number): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (_, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(n) || n > 0x10ffff) throw new XmlError(`bad character reference &${e};`, line);
      return String.fromCodePoint(n);
    }
    if (!(e in ENT)) throw new XmlError(`unknown entity &${e}; (only &lt; &gt; &amp; &quot; &apos;)`, line);
    return ENT[e];
  });
}

const NAME = /^[A-Za-z_:][\w.:-]*/;

export function parseXml(src: string, maxNodes = 200_000): XmlNode {
  let i = 0, line = 1, nodes = 0;
  const adv = (n: number) => { for (let k = 0; k < n; k++) if (src.charCodeAt(i + k) === 10) line++; i += n; };
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null, comment = false;
  /** an open element, as its own first line shows it */
  const says = (n: XmlNode) => `<${n.tag}${n.attrs.name ? ` name="${n.attrs.name}"` : ''}>`;
  const skipWs = () => { while (i < src.length && /\s/.test(src[i])) adv(1); };
  if (src.charCodeAt(0) === 0xfeff) i = 1;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) {
      if (src.slice(i).trim()) throw new XmlError('text after the root element', line);
      adv(src.length - i); break;
    }
    const text = src.slice(i, lt);
    if (stack.length) stack[stack.length - 1].text += decode(text, line);
    else if (text.trim()) throw new XmlError('text outside the root element', line);
    adv(lt - i);
    if (src.startsWith('<!--', i)) {
      const e = src.indexOf('-->', i + 4);
      if (e < 0) throw new XmlError('unclosed comment', line);
      // XML forbids "--" inside a comment; browsers (and urdf-loader, which uses the browser's parser) refuse it
      if (src.slice(i + 4, e).includes('--') || src[e - 1] === '-') throw new XmlError('"--" is not allowed inside an XML comment <!-- ... -->', line);
      comment = true;
      adv(e + 3 - i); continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const e = src.indexOf(']]>', i);
      if (e < 0) throw new XmlError('unclosed CDATA', line);
      if (stack.length) stack[stack.length - 1].text += src.slice(i + 9, e);
      adv(e + 3 - i); continue;
    }
    if (src.startsWith('<!', i)) throw new XmlError('DOCTYPE and ENTITY declarations are not allowed in a URDF', line);
    if (src.startsWith('<?', i)) {
      const e = src.indexOf('?>', i);
      if (e < 0) throw new XmlError('unclosed processing instruction', line);
      if (!/^<\?xml[\s?]/.test(src.slice(i, e + 2)) || root || stack.length) throw new XmlError('only the <?xml ...?> declaration is allowed', line);
      if (comment) throw new XmlError('<?xml ...?> has to come first, before any comment', line);
      adv(e + 2 - i); continue;
    }
    if (src[i + 1] === '/') {
      const m = NAME.exec(src.slice(i + 2));
      if (!m) throw new XmlError('bad closing tag', line);
      const top = stack.pop();
      if (!top) throw new XmlError(`</${m[0]}> closes nothing`, line);
      // which of the two is the mistake: a closing tag that was forgotten (it stands at the line it belongs to), or one that is spelt wrong
      if (top.tag !== m[0]) throw stack.some((n) => n.tag === m[0]) ? new XmlError(`${says(top)} is never closed: </${m[0]}> comes first, on line ${line}`, top.line) : new XmlError(`</${m[0]}> closes nothing: ${says(top)} from line ${top.line} is still open`, line);
      adv(2 + m[0].length); skipWs();
      if (src[i] !== '>') throw new XmlError(`bad closing tag </${m[0]}>`, line);
      adv(1); top.end = i;
      continue;
    }
    // an opening tag
    const startLine = line, start = i;
    adv(1);
    const m = NAME.exec(src.slice(i));
    if (!m) throw new XmlError('bad tag name', line);
    adv(m[0].length);
    const node: XmlNode = { tag: m[0], attrs: {}, children: [], line: startLine, start, end: -1, text: '' };
    if (++nodes > maxNodes) throw new XmlError(`more than ${maxNodes} elements`, line);
    for (;;) {
      skipWs();
      if (src[i] === '/' && src[i + 1] === '>') { adv(2); node.end = i; break; }
      if (src[i] === '>') { adv(1); break; }
      const a = NAME.exec(src.slice(i));
      if (!a) throw new XmlError(`bad attribute in <${node.tag}>`, line);
      adv(a[0].length); skipWs();
      if (src[i] !== '=') throw new XmlError(`attribute ${a[0]} in <${node.tag}> has no value`, line);
      adv(1); skipWs();
      const q = src[i];
      if (q !== '"' && q !== "'") throw new XmlError(`attribute ${a[0]} in <${node.tag}> is not quoted`, line);
      const e = src.indexOf(q, i + 1);
      if (e < 0) throw new XmlError(`unclosed attribute ${a[0]}`, line);
      const raw = src.slice(i + 1, e);
      if (raw.includes('<')) throw new XmlError(`"<" inside attribute ${a[0]}`, line);
      if (a[0] in node.attrs) throw new XmlError(`attribute ${a[0]} repeated in <${node.tag}>`, line);
      node.attrs[a[0]] = decode(raw, line);
      adv(e + 1 - i);
    }
    if (stack.length) stack[stack.length - 1].children.push(node);
    else if (root) throw new XmlError('more than one root element', startLine);
    else root = node;
    if (node.end < 0) stack.push(node);
  }
  if (stack.length) throw new XmlError(`${says(stack[stack.length - 1])} is never closed`, stack[stack.length - 1].line);
  if (!root) throw new XmlError('no root element', 1);
  return root;
}

export const kids = (n: XmlNode, tag: string) => n.children.filter((c) => c.tag === tag);
export const kid = (n: XmlNode, tag: string) => n.children.find((c) => c.tag === tag) ?? null;
