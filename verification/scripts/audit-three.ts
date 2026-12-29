// Opt-in exploration of stronger guarantees. Report runtime discrepancies
// without making the normal verification suite depend on unfixed bugs.
import { deepStrictEqual, ok } from 'node:assert';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compile, verifyWithEvidence } from '@verifyscript/core';

const math = resolve('../src/math');
const load = (name: string) => import(pathToFileURL(join(math, name + '.js')).href);
const dir = mkdtempSync(join(tmpdir(), 'verifyscript-audit-'));
try {
  // Use a private copy because restricting lerp globally would remove
  // coverage of extrapolation. The executable source stays unchanged.
  const source = readFileSync(join(math, 'MathUtils.js'), 'utf8');
  const file = join(dir, 'MathUtils.js');
  const probe = source
    .replace(' */\nfunction lerp(', ' * @requires t <= 1\n */\nfunction lerp(')
    .replace(
      ' */\nfunction damp(',
      ' * @requires Number.isFinite( x ) && Number.isFinite( y ) && !Number.isNaN( - lambda * dt )\n */\nfunction damp(',
    );
  writeFileSync(file, probe);
  const report = await verifyWithEvidence([file], { isolated: true, numericMode: 'float64' });
  deepStrictEqual(report.diagnostics, []);
  const goals = report.evidence.find((entry) => entry.name === 'damp')?.goals;
  const bound = goals?.find(
    (goal) => goal.violation === 'Precondition failed calling lerp' && goal.support?.used.length,
  );
  deepStrictEqual(bound?.support?.used, [{ kind: 'external', name: 'Math.exp' }]);
  console.log('damp supplies lerp with t <= 1 using the Math.exp contract.', bound?.support);

  // Axis-aligned segments only. A same-sign half-sum avoids overflow.
  // Prove the two exact test families independently of Three.js.
  const record = join(dir, 'segment.vts');
  writeFileSync(
    record,
    `export function segment(a:number,b:number):{readonly center:number; readonly radius:number}
    requires (a === 0 && b === 4) || (a === b && (a === 1e308 || a === -1e308));
    ensures midpoint: result.center === (a === b ? a : 2);
    ensures extent: result.radius === (a === b ? 0 : 2);
  { return {center:a*0.5+b*0.5,radius:(b-a)*0.5}; }`,
  );
  const result = await compile([record], { numericMode: 'float64' });
  deepStrictEqual(result.diagnostics, []);
  const { segment } = await import('data:text/javascript,' + encodeURIComponent(result.outputs[0].javascript));
  const { Box3 } = await load('Box3');
  const { Vector3 } = await load('Vector3');
  const { Sphere } = await load('Sphere');
  const expected = segment(0, 4);
  for (const key of ['fresh', 'min', 'max']) {
    const box = new Box3(new Vector3(), new Vector3(4, 0, 0));
    const target = new Sphere(key === 'fresh' ? new Vector3() : box[key]);
    box.getBoundingSphere(target);
    const actual = { center: target.center.x, radius: target.radius };
    if (key === 'fresh') deepStrictEqual(actual, expected);
    if (actual.center !== expected.center || actual.radius !== expected.radius)
      console.log('Box3.getBoundingSphere with center === box.' + key, { expected, actual });
  }
  for (const n of [2, 3]) {
    const Box = (await load('Box' + n))['Box' + n];
    const Vector = (await load('Vector' + n))['Vector' + n];
    for (const x of [1e308, -1e308]) {
      const box = new Box(new Vector(x, 0, 0), new Vector(x, 0, 0));
      ok(!box.isEmpty());
      const actual = box.getCenter(new Vector()).x;
      const center = segment(x, x).center;
      if (actual !== center) console.log('Box' + n + '.getCenter', { expected: center, actual });
    }
  }
} finally {
  rmSync(dir, { force: true, recursive: true });
}
