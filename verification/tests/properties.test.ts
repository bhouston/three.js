import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { suggestProperties } from '@verifyscript/core';
import { inspectProperties } from '../../node_modules/@verifyscript/core/dist/properties.js';
import { threeSuggesters } from '../src/suggesters.js';

const options = { suggesters: threeSuggesters };

const dir = mkdtempSync(join(tmpdir(), 'verifyscript-properties-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
function fixture(input: string) {
  const file = join(dir, 'case.js');
  writeFileSync(file, input);
  return file;
}
const params = `/**
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @return {number}
`;
test('suggests and checks bounds and endpoint properties independently', async () => {
  const input =
    params +
    ' */ function clamp(a,b,t){return Math.max(b,Math.min(a,t));}\n' +
    params +
    ' */ function lerp(a,b,t){return a;}';
  const file = fixture(input);
  const suggestions = await suggestProperties(file, options);
  expect(suggestions.map((s) => [s.name, s.status])).toEqual([
    ['clamp', 'proved'],
    ['lerp', 'proved'],
    ['lerp', 'refuted'],
  ]);
  expect(readFileSync(file, 'utf8')).toBe(input);
  expect(await suggestProperties(fixture('function clamp(x){return x;}'), options)).toEqual([]);
});
test('a preexisting failure is not evidence against a suggestion', async () => {
  const input = params + ' * @ensures result !== a\n */ function lerp(a,b,t){return a;}';
  expect((await suggestProperties(fixture(input), options)).map((s) => s.status)).toEqual([
    'inconclusive',
    'inconclusive',
  ]);
});
test.each([
  // The solver found a problem outside the suggestion, whatever the function is called.
  ['Precondition failed calling half', 'half', 'return half(a);', 'inconclusive'],
  ['Precondition failed calling expectedHalf', 'expectedHalf', 'return expectedHalf(a);', 'inconclusive'],
  // These never reach the solver.
  ["TS2304 Cannot find name 'missing'.", 'half', 'return missing(a);', 'unsupported'],
  [
    'A function inside a function can be a const, be called at once, or be passed to an array method or to a checked function. It cannot be stored in another way or returned',
    'half',
    'let c; c = () => a; return a;',
    'unsupported',
  ],
  ['Recursive call to lerp requires decreases', 'half', 'return lerp(a, b, t);', 'unsupported'],
])('%s has a status that does not depend on its wording', async (reason, callee, body, status) => {
  const input = `/** @param {number} x
 * @return {number}
 * @requires x > 0
 * @ensures result > 0
 */ function ${callee}(x){return x;}
${params} */ function lerp(a,b,t){${body}}`;
  const suggestions = await suggestProperties(fixture(input), options);
  expect(suggestions).toHaveLength(2);
  expect(suggestions).toMatchObject(suggestions.map(() => ({ name: 'lerp', status, reason })));
});
test('a successful probe cannot establish a general property', async () => {
  const inputs: string[] = [];
  const result = await inspectProperties(
    'probe.js',
    params + ' */ function inverseLerp(a,b,t){return a;}',
    async (input) => {
      inputs.push(input);
      return {
        verified: ['inverseLerp'],
        diagnostics:
          inputs.length === 1
            ? []
            : [{ file: 'probe.js', line: 1, column: 1, kind: 'other', message: 'Inconclusive solver result' }],
      };
    },
    threeSuggesters,
  );
  expect(inputs[0]).toContain('@requires');
  expect(inputs[1]).not.toContain('@requires');
  expect(result[0]?.status).toBe('inconclusive');
});
test('suggestions use vector widths and actual buffer writes and identify relational checks', async () => {
  const file = fixture(`class Vector2{
 x=0; y=0;
 /** @param {Vector2} v
  * @return {Vector2} */
 copy(v){this.x=v.x;this.y=v.y;return this;}
 normalize(){} clone(){} add(v){return v;}
 /** @param {Array<number>} array
  * @param {number} offset
  * @return {Array<number>}
  * @requires offset === 0
  * @requires array.length === 3
  * @ensures result === array
  */
 toArray(array,offset){array[offset]=this.x;array[offset+1]=this.y;return array;}
 }
 class Matrix3 { transpose(){} invert(){} }
 class Sphere { containsPoint(p){return p.x<this.radius;} }
 class Box2 { getCenter(t){return t.addVectors(this.min,this.max);} }
 class Other { toArray(buffer){return buffer;} write(values){values[0]=1;} }`);
  const suggestions = await suggestProperties(file, options);
  expect(suggestions.filter((s) => s.status === 'proved').map((s) => s.property)).toEqual([
    'Object.is(this.x, old(v.x))',
    'Object.is(this.y, old(v.y))',
    'Object.is(array[2], old(array[2]))',
  ]);
  expect(suggestions.filter((s) => s.status === 'unsupported').map((s) => s.name)).toEqual([
    'Vector2.normalize',
    'Vector2.clone',
    'Vector2.add',
    'Vector2.toArray',
    'Matrix3.transpose',
    'Matrix3.invert',
    'Sphere.containsPoint',
    ...Array(2).fill('Box2.getCenter'),
    'Other.write',
  ]);
});
test('rejects non-JavaScript paths', async () => {
  await expect(suggestProperties('example.ts', options)).rejects.toThrow('JavaScript');
});

test('an accidental extra write violates the independent frame', async () => {
  const file = fixture(`class Vector2 {
 /** @param {Array<number>} a
  * @param {number} i
  * @return {Array<number>}
  * @requires i === 0
  * @requires a.length === 3
  * @ensures result === a
  */
 toArray(a,i){a[i]=this.x;a[i+1]=this.y;a[i+2]=1;return a;}
}`);
  expect((await suggestProperties(file, options))[0]).toMatchObject({
    status: 'refuted',
    property: 'Object.is(a[2], old(a[2]))',
  });
});

test('a labeled probe counterexample refutes its own proposal and avoids a full check', async () => {
  const source = params + ' * @ensures suggestedProperty: true\n */ function inverseLerp(a,b,t){return a;}';
  const inputs: string[] = [];
  const counterexample = { a: '-1e308', b: '1e308', t: '0' };
  const suggestions = await inspectProperties(
    'probe.js',
    source,
    async (input) => {
      inputs.push(input);
      return {
        verified: [],
        diagnostics: [
          {
            file: 'probe.js',
            line: 5,
            column: 1,
            kind: 'postcondition',
            message: 'Postcondition failed',
            clause: 'suggestedProperty_',
            counterexample,
          },
        ],
      };
    },
    threeSuggesters,
  );
  expect(inputs).toHaveLength(1);
  expect(inputs[0]).toContain('@requires Object.is(a, -1e308)');
  expect(inputs[0]).toContain('@ensures suggestedProperty_:');
  expect(suggestions).toMatchObject([{ name: 'inverseLerp', status: 'refuted', counterexample }]);
});

test('Box3 suggests all axes and distinguishes absent results from unsupported proposals', async () => {
  const source = `class Box3 {
    /** @param {Vector3} point */
    getCenter(point){ return point.addVectors(this.min,this.max); }
  }`;
  const suggestions = await inspectProperties(
    'box.js',
    source,
    async (input) => ({
      verified: [],
      diagnostics: input.includes('point.z')
        ? [{ file: 'box.js', line: 1, column: 1, message: 'Unsupported expression' }]
        : [],
    }),
    threeSuggesters,
  );
  expect(suggestions.map((s) => [s.status, s.reason])).toEqual([
    ['inconclusive', 'No verification result'],
    ['inconclusive', 'No verification result'],
    ['unsupported', 'Unsupported expression'],
  ]);
  for (const suggestion of suggestions) expect(suggestion.property).toContain('old(this.min.z) <= old(this.max.z)');
});

test('does not infer properties from rest parameters, destructuring or computed names', async () => {
  const source = `class Vector3 { x = 0; copy(...args){return args;} add({x}){return x;} ['normalize'](){} }`;
  expect(
    await inspectProperties(
      'vector.js',
      source,
      async () => {
        throw new Error('unexpected proposal');
      },
      threeSuggesters,
    ),
  ).toEqual([]);
});
