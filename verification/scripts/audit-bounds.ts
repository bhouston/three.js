// Compare the same arithmetic and inclusive bounds, separately from the
// runtime observations on the pinned fork. Timings include each API call.
import { deepStrictEqual, ok } from 'node:assert';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verify, verifyBounds, type Binary64Domain } from '@verifyscript/core';

const load = (name: string) => import(pathToFileURL('../src/math/' + name + '.js').href);
const { Vector3 } = await load('Vector3');
const { Sphere } = await load('Sphere');
const epsilon = 2 ** -40;
for (const x of [3, 3.000000000000001]) {
  const v = new Vector3(x, 4, 0).normalize();
  ok(Math.abs(v.length() - 1) <= epsilon);
}
ok(new Sphere(new Vector3(), 4).containsPoint(new Vector3(2, 3, 0)));

const cases: {
  expression: string;
  domains: Record<string, Binary64Domain>;
  min: number;
  max: number;
  fails?: boolean;
}[] = [];
const center = '(a + b) * 0.5';
const corrected = 'Number.isFinite(a + b) ? (a + b) * 0.5 : a * 0.5 + b * 0.5';
const values = [1e308, -1e308, Number.MIN_VALUE, -Number.MIN_VALUE];
for (const n of [2, 3]) {
  const Box = (await load('Box' + n))['Box' + n];
  const Vector = (await load('Vector' + n))['Vector' + n];
  for (const x of values) {
    const box = new Box(new Vector(x, 0, 0), new Vector(x, 0, 0));
    deepStrictEqual(box.getCenter(new Vector()).x, (x + x) * 0.5);
  }
}
for (const x of values) {
  const input = { domains: { a: x, b: x }, min: x, max: x };
  cases.push({ ...input, expression: center, fails: !Number.isFinite(x + x) }, { ...input, expression: corrected });
}
// Vector3.normalize multiplies each coordinate by the reciprocal length.
// The positive domain rules out the zero-length fallback.
const inv = '(1 / Math.sqrt(x*x + y*y + z*z))';
const squares = ['x', 'y', 'z'].map((k) => `(${k} * ${inv}) * (${k} * ${inv})`).join(' + ');
cases.push(
  {
    expression: `Math.sqrt(${squares})`,
    domains: { x: [3, 3.000000000000001], y: 4, z: 0 },
    min: 1 - epsilon,
    max: 1 + epsilon,
  },
  { expression: 'x*x + y*y + z*z', domains: { x: [1, 2], y: [2, 3], z: 0 }, min: 0, max: 16 },
);

const dir = mkdtempSync(join(tmpdir(), 'verifyscript-bounds-'));
try {
  const file = join(dir, 'comparison.js');
  const code = cases
    .map(({ expression, domains, min, max }, index) => {
      const keys = Object.keys(domains);
      const tags = keys.map((k) => ' * @param {number} ' + k).join('\n');
      const constraints = Object.entries(domains)
        .map(([k, v]) => (typeof v === 'number' ? `Object.is(${k}, ${v})` : `${k} >= ${v[0]} && ${k} <= ${v[1]}`))
        .join(' && ');
      return `/**
${tags}
 * @return {number}
 * @requires ${constraints}
 * @ensures result >= ${min} && result <= ${max}
 */
function case${index}(${keys.join(',')}){ return ${expression}; }`;
    })
    .join('\n');
  writeFileSync(file, code);
  const start = performance.now();
  const results = cases.map(({ expression, domains, min, max }) =>
    verifyBounds(expression, domains, { kind: 'between', min, max }),
  );
  const elapsed = performance.now() - start;
  deepStrictEqual(
    results.map((r) => r.status),
    cases.map((c) => (c.fails ? 'refuted' : 'proved')),
  );
  const before = performance.now();
  const solver = await verify([file], { numericMode: 'float64', isolated: true });
  const solverMs = performance.now() - before;
  const failures = solver.diagnostics.filter((d) => d.message === 'Postcondition failed' && d.counterexample);
  const unknown = solver.diagnostics.filter((d) => d.message.startsWith('Inconclusive solver result'));
  deepStrictEqual([...failures, ...unknown].length, solver.diagnostics.length, JSON.stringify(solver.diagnostics));
  deepStrictEqual(solver.verified.length + solver.diagnostics.length, cases.length);
  deepStrictEqual(failures.length, 2);
  console.table({
    intervals: {
      ms: elapsed,
      proved: results.filter((r) => r.status === 'proved').length,
      refuted: results.filter((r) => r.status === 'refuted').length,
      inconclusive: results.filter((r) => r.status === 'inconclusive').length,
    },
    solver: { ms: solverMs, proved: solver.verified.length, refuted: failures.length, inconclusive: unknown.length },
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
