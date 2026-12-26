// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the part of Python's own library that the site ships (python_stdlib.zip, trimmed by tools/build_arena_assets.mjs), compiled beforehand. As source text,
 * every visitor's browser compiled some hundred files each time the model started. The same Python that runs in the browser (Pyodide, here in Node)
 * compiles them once. The code is the same, its assertions included; what is left out are the texts that explain it and the tables of line numbers. The
 * model's own files stay as source, because their hashes are on record.
 *
 *   node tools/v10/compile_stdlib.mjs [public/generated/pyodide/python_stdlib.zip]
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPyodide } from 'pyodide';
import { trimmedStdlib, zip } from '../build_arena_assets.mjs';

const file = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '../../public/generated/pyodide/python_stdlib.zip');
const before = readFileSync(file), { entries } = trimmedStdlib(before, ['/']);   // (all that is in it)
const source = entries.filter(([name]) => name.endsWith('.py'));
if (!source.length) { console.log('python_stdlib.zip is compiled already'); process.exit(0); }
const py = await loadPyodide();
const compile = py.runPython(`
import ast, importlib._bootstrap_external as files, sys
top = [p for p in sys.path if p.endswith('.zip')][0]
def bare(code):
    # without the table that says which line a mistake is on: the source is not there to look it up in
    return code.replace(co_linetable=b'', co_consts=tuple(bare(c) if hasattr(c, 'co_code') else c for c in code.co_consts))
def compiled(name, text):
    tree = ast.parse(text.to_bytes(), f'{top}/{name}')
    if not name.startswith('_pyodide/'):   # (Pyodide hands its own texts on to its functions)
        for n in ast.walk(tree):
            if isinstance(n, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and ast.get_docstring(n, clean=False) is not None:
                n.body[0].value = ast.copy_location(ast.Constant(None), n.body[0].value)
    # not checked against a source file when it is loaded: there is none
    return files._code_to_hash_pyc(bare(compile(tree, f'{top}/{name}', 'exec', dont_inherit=True, optimize=0)), bytes(8), False)
compiled`);
const out = entries.map(([name, data]) => {
  if (!name.endsWith('.py')) return [name, data];
  const made = compile(name, new Uint8Array(data)), bytes = Buffer.from(made.toJs());
  made.destroy();
  return [`${name}c`, bytes];
}).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const after = zip(out);
writeFileSync(file, after);
// the list of the site's Python files says what is really there
const list = join(dirname(file), '../arena/manifest.json');
if (!process.argv[2] && existsSync(list)) {
  const m = JSON.parse(readFileSync(list, 'utf-8'));
  Object.assign(m.pyodide_files['python_stdlib.zip'], { bytes: after.length, sha256: createHash('sha256').update(after).digest('hex'), compiled: true });
  writeFileSync(list, JSON.stringify(m, null, 1) + '\n');
}
console.log(`python_stdlib.zip: ${source.length} files compiled, ${before.length} -> ${after.length} bytes`);
process.exit(0);
