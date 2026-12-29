import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { suggestProperties, verify } from '@verifyscript/core';
import { threeSuggesters } from '../src/suggesters.js';

const box = `class Vector3 {
  x = 0;
  y = 0;
  z = 0;
  /** @param {Vector3} v
   * @return {Vector3}
   * @ensures result === this
   * @ensures Object.is(this.x, old(v.x))
   * @ensures Object.is(this.y, old(v.y))
   * @ensures Object.is(this.z, old(v.z)) */
  copy(v){ this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  /** @param {Array<number>} array
   * @param {number} offset
   * @return {Array<number>} */
  toArray(array, offset){ array[offset] = this.x; return array; }
}
class Box3 {
  /** @param {Vector3} target
   * @return {Vector3} */
  getCenter(target){ return target.addVectors(this.min, this.max); }
}`;
// Alpha-renamed copy: classes, methods, fields and parameters.
const renames: [string, string][] = Object.entries({
  Vector3: 'Triple',
  Box3: 'Crate',
  copy: 'assign',
  toArray: 'dump',
  getCenter: 'midpoint',
  v: 'src',
  array: 'buf',
  offset: 'at',
  target: 'out',
  min: 'lo',
  max: 'hi',
  x: 'p',
  y: 'q',
  z: 'r',
});
const rename = (text: string) =>
  renames.reduce((s, [from, to]) => s.replaceAll(new RegExp(`\\b${from}\\b`, 'g'), to), text);
const strip = (s: { file: string }) => ({ ...s, file: '' });

test('core suggestions and verification do not depend on Three.js names', async ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), 'verifyscript-names-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const original = join(dir, 'box.js');
  const renamed = join(dir, 'crate.js');
  writeFileSync(original, box);
  writeFileSync(renamed, rename(box));

  const core = (await suggestProperties(original)).map(strip);
  expect(core).toHaveLength(1);
  expect(core.map((s) => JSON.parse(rename(JSON.stringify(s))))).toEqual((await suggestProperties(renamed)).map(strip));

  const options = { isolated: true, numericMode: 'float64' } as const;
  const verified = (await verify([original], options)).verified;
  expect(verified).toContain('Vector3.copy');
  expect(verified.map(rename)).toEqual((await verify([renamed], options)).verified);

  // The Three.js rules still recognize the original names only.
  const three = await suggestProperties(original, { suggesters: threeSuggesters });
  expect(three.map((s) => [s.name, s.status])).toEqual([
    ...['x', 'y', 'z'].map(() => ['Vector3.copy', 'proved']),
    ...['span', 'round trip'].map(() => ['Vector3.toArray', 'unsupported']),
    ...['x', 'y', 'z'].map(() => ['Box3.getCenter', expect.any(String)]),
  ]);
  expect((await suggestProperties(renamed, { suggesters: threeSuggesters })).map(strip)).toEqual(
    (await suggestProperties(renamed)).map(strip),
  );
});

// Fixed-width matrix storage is whichever field with a top-level length
// precondition is not declared as anything but `Array<number>`, not a field
// literally named `elements`.
const matrix = `class Matrix2 {
  constructor() {
    /** @type {Array<number>} */
    this.elements = [1, 0, 0, 1];
  }
  /** @param {Matrix2} m
   * @return {Matrix2}
   * @requires this.elements.length === 4
   * @requires m.elements.length === 4
   * @ensures result === this
   * @ensures Object.is(this.elements[0], old(m.elements[0]))
   * @ensures Object.is(this.elements[3], old(m.elements[3])) */
  copy(m){ const te = this.elements, me = m.elements; te[0] = me[0]; te[1] = me[1]; te[2] = me[2]; te[3] = me[3]; return this; }
}`;
const matrixRenames: [string, string][] = Object.entries({
  Matrix2: 'Grid',
  elements: 'cells',
  copy: 'assign',
  m: 'src',
  te: 'mine',
  me: 'theirs',
});
const renameMatrix = (text: string) =>
  matrixRenames.reduce((s, [from, to]) => s.replaceAll(new RegExp(`\\b${from}\\b`, 'g'), to), text);
const options = { isolated: true, numericMode: 'float64' } as const;

async function verifySource(source: string) {
  const dir = mkdtempSync(join(tmpdir(), 'verifyscript-matrix-'));
  try {
    const file = join(dir, 'matrix.js');
    writeFileSync(file, source);
    const { verified, diagnostics } = await verify([file], options);
    return { verified, messages: diagnostics.map((d) => d.message) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('matrix storage does not depend on the field name elements', async () => {
  const original = await verifySource(matrix);
  expect(original).toEqual({ verified: ['Matrix2.copy'], messages: [] });
  const renamed = await verifySource(renameMatrix(matrix));
  expect(renamed).toEqual({ verified: original.verified.map(renameMatrix), messages: [] });
});

test('a renamed storage field still rejects out-of-width writes', async () => {
  const bad = renameMatrix(matrix).replace('mine[3] = theirs[3];', 'mine[4] = theirs[3];');
  expect(await verifySource(bad)).toEqual({
    verified: [],
    messages: ['Expected a constant index below a length that a precondition states'],
  });
});

test('a field declared as another type is not matrix storage', async () => {
  const typed = renameMatrix(matrix).replace('@type {Array<number>}', '@type {Array<Grid>}');
  expect((await verifySource(typed)).verified).toEqual([]);
});
