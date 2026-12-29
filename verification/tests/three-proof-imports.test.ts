import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { expect, test } from 'vitest';
import { compile } from '@verifyscript/core';

test('Three.js clamp consumes a shared bounds proof and rejects a broken lemma', async ({ onTestFinished }) => {
  const path = resolve('../src/math/MathUtils.js');
  const three = await import(/* @vite-ignore */ pathToFileURL(path).href);
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022);
  const clamp = source.statements.filter(ts.isFunctionDeclaration).find((fn) => fn.name?.text === 'clamp');
  const body = clamp?.body?.getText(source);
  if (!body) throw new Error('Missing Three.js clamp body');

  const dir = mkdtempSync(join(tmpdir(), 'verifyscript-three-imports-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const bounds = join(dir, 'bounds.vts');
  const client = join(dir, 'client.vts');
  const params = 'value: float64, min: float64, max: float64';
  const proof = `export spec function bounded(x: float64, a: float64, b: float64): boolean {
    return x >= a && x <= b;
  }
  export lemma function boundClamp(${params}): void
    requires !Number.isNaN(value) && min <= max;
    ensures bounded(Math.max(min, Math.min(max, value)), min, max);
  {}`;
  writeFileSync(bounds, proof);
  // Preserve the fork's executable body, adding only an erased lemma call.
  writeFileSync(
    client,
    `import { bounded, boundClamp } from './bounds.vts';
    export function clamp(${params}): float64
      requires !Number.isNaN(value) && min <= max;
      ensures bounded(result, min, max);
    ${body.replace('{', '{ boundClamp(value, min, max);')}`,
  );
  const build = () => compile([client]);
  const ok = await build();
  expect(ok.diagnostics).toEqual([]);
  expect(ok.verified).toEqual(['bounded', 'boundClamp', 'clamp']);
  const { javascript, declarations } = ok.outputs[0];
  expect(javascript + declarations).not.toMatch(/bounded|boundClamp|import/);
  const emitted = await import(/* @vite-ignore */ 'data:text/javascript,' + encodeURIComponent(javascript));

  // Erasure should preserve runtime behavior even outside the verified domain.
  const values = [-Infinity, -1, -0, 0, Number.MIN_VALUE, 1, Infinity, NaN];
  for (const x of values)
    for (const min of values)
      for (const max of values) {
        expect(emitted.clamp(x, min, max)).toBe(three.clamp(x, min, max));
      }

  writeFileSync(bounds, proof.replace('Math.min(max, value)', 'value'));
  const bad = await build();
  expect(bad.outputs).toEqual([]);
  expect(bad.diagnostics).toMatchObject([
    { file: bounds, message: 'Postcondition failed' },
    { file: client, message: 'Unverified callee boundClamp' },
  ]);
});
