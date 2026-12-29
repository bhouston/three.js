import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { deepStrictEqual } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { assertDataFields, suggestProperties, verify, verifyWithAssumptions } from '@verifyscript/core';
import { threeSuggesters } from '../src/suggesters.js';

const mathModule = (name: string) => import(pathToFileURL('../src/math/' + name + '.js').href);

function close(x: number, y: number, tolerance: number) {
  if (!(Math.abs(x - y) <= tolerance)) throw new Error(`Expected ${x} within ${tolerance} of ${y}`);
}

// A copy of a module must still find its imports, since base classes are read.
function writeCopy(file: string, text: string, original: string) {
  const imports = relative(dirname(file), resolve(dirname(original))) + '/';
  writeFileSync(file, text.replace(/(?<= from ')(?=\.\.?\/)/g, imports));
}

// Replace the formula contract with independent expected values. Separate
// queries let the solver propagate the exact inputs before bit-blasting.
const path = '../src/math/interpolants/LinearInterpolant.js';
const source = readFileSync(path, 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'verifyscript-three-'));
try {
  // With x(s) = s³ and y(s) = s the independent reference is the cube root.
  const { BezierInterpolant } = await mathModule('interpolants/BezierInterpolant');
  for (const Storage of [Float32Array, Float64Array]) {
    const curve = new BezierInterpolant(new Storage([0, 1]), new Storage([0, 1]), 1);
    curve.outTangents = new Storage([0, 1 / 3, 0, 0]);
    curve.inTangents = new Storage([0, 0, 0, 2 / 3]);
    const time = 2 ** -21;
    deepStrictEqual(Math.cbrt(time), 2 ** -7);
    deepStrictEqual(curve.evaluate(time)[0], time);
    close(curve.evaluate(0.125)[0], 0.5, 1e-7);
  }
  console.log('✓ Reproduced the Bézier flat time tangent failure');

  // Exercise the fork's actual implementation with conditional guarantees.
  const math = readFileSync('../src/math/MathUtils.js', 'utf8');
  // Keep the implementation and its original contract together.
  const inverse = math.indexOf('function inverseLerp(');
  const inverseFile = join(dir, 'inverse.js');
  writeFileSync(inverseFile, math.slice(math.lastIndexOf('/**', inverse), math.indexOf('\n}', inverse) + 2));
  deepStrictEqual(await verify([inverseFile], { isolated: true, numericMode: 'float64' }), {
    verified: ['inverseLerp'],
    diagnostics: [],
  });
  const [midpoint] = await suggestProperties(inverseFile, { suggesters: threeSuggesters });
  deepStrictEqual(midpoint?.status, 'refuted');
  deepStrictEqual(midpoint?.counterexample?.$result, '0');

  const { inverseLerp, ceilPowerOfTwo, floorPowerOfTwo } = await mathModule('MathUtils');
  deepStrictEqual(inverseLerp(-1e308, 1e308, 0), 0);
  const { Vector3 } = await mathModule('Vector3');
  const { Line3 } = await mathModule('Line3');
  for (const x of [1, 1e200, 1e-200]) {
    const line = new Line3(new Vector3(), new Vector3(x, 0, 0));
    const parameter = line.closestPointToPointParameter(line.end, true);
    const point = line.closestPointToPoint(line.end, true, new Vector3());
    // The geometric answer is always (1, line.end). Pin the two known failures.
    deepStrictEqual(parameter, x === 1 ? 1 : x === 1e200 ? NaN : 0);
    deepStrictEqual(point, x === 1 ? line.end : x === 1e200 ? new Vector3(NaN, NaN, NaN) : line.start);
  }
  console.log('✓ Reproduced Line3 endpoint projection overflow and underflow');

  const [containment] = await suggestProperties('../src/math/Sphere.js', {
    suggesters: threeSuggesters,
  });
  deepStrictEqual(containment?.name, 'Sphere.containsPoint');
  deepStrictEqual(containment?.status, 'refuted');
  const { Sphere } = await mathModule('Sphere');
  deepStrictEqual(new Sphere(new Vector3(), 1e200).containsPoint(new Vector3(2e200, 2e200, 2e200)), true);
  console.log('✓ Reproduced the inverseLerp midpoint and sphere containment failures');

  // Compare the same ray against three queries. The direction has unit
  // length in binary64, but multiplying the two small factors gives -0.
  const { Ray } = await mathModule('Ray');
  const { Plane } = await mathModule('Plane');
  const plane = new Plane(new Vector3(1, 0, 0), 0);
  const ray = new Ray(new Vector3(1e-300, 0, 0), new Vector3(-1e-300, 1, 0));
  deepStrictEqual(ray.direction.length(), 1);
  deepStrictEqual(ray.distanceToPlane(plane), 1);
  deepStrictEqual(ray.intersectPlane(plane, new Vector3()), new Vector3(0, 1, 0));
  deepStrictEqual(ray.intersectsPlane(plane), false);

  // Keep the method body intact and challenge it with the independent hit
  // above. Copy sibling classes for isolated method resolution.
  const mathDir = join(dir, 'math');
  cpSync('../src/math', mathDir, { recursive: true });
  const rayFile = join(mathDir, 'Ray.js');
  const raySource = readFileSync(rayFile, 'utf8');
  const inputs = {
    'this.origin.x': 1e-300,
    'this.origin.y': 0,
    'this.origin.z': 0,
    'this.direction.x': -1e-300,
    'this.direction.y': 1,
    'this.direction.z': 0,
    'plane.normal.x': 1,
    'plane.normal.y': 0,
    'plane.normal.z': 0,
    'plane.constant': 0,
  };
  const requires = Object.entries(inputs)
    .map(([key, value]) => ' * @requires Object.is( ' + key + ', ' + value + ' )')
    .join('\n');
  const probe = raySource.replace(
    /\* @ensures result === \( distance === 0 \|\| slope \* distance < 0 \)/,
    requires + '\n * @ensures hit: result === true',
  );
  if (probe === raySource) throw new Error('Missing Ray.intersectsPlane contract');
  writeFileSync(rayFile, probe);
  const claim = await verify([rayFile], { isolated: true, numericMode: 'float64' });
  deepStrictEqual(
    claim.diagnostics.map((d) => [d.message, d.clause]),
    [['Postcondition failed', 'hit']],
  );
  console.log('✓ Ray.intersectsPlane misses a forward hit when the product underflows');

  // Runtime samples for suggestions that require multiple calls.
  const { Matrix3 } = await mathModule('Matrix3');
  const vector = new Vector3(0.3, 0.4, -0);
  const copy = new Vector3().copy(vector);
  const clone = vector.clone();
  if (clone === vector) throw new Error('clone returned its receiver');
  deepStrictEqual(copy, vector);
  deepStrictEqual(clone, vector);
  const array = [11, 0, 0, 0, 22];
  deepStrictEqual(new Vector3().fromArray(vector.toArray(array, 1), 1), vector);
  deepStrictEqual([array[0], array[4]], [11, 22]);
  const delta = new Vector3(-0.1, 0.6, 1);
  const restored = clone.add(delta).sub(delta);
  for (const axis of ['x', 'y', 'z']) close(restored[axis], vector[axis], 1e-15);
  close(copy.normalize().length(), 1, 1e-12);
  const matrix = new Matrix3().set(2, 1, 0, 0, 3, 0, 0, 0, 1);
  deepStrictEqual(matrix.clone().transpose().transpose(), matrix);
  const product = matrix.clone().multiply(matrix.clone().invert());
  for (let i = 0; i < 9; i++) close(product.elements[i], i % 4 === 0 ? 1 : 0, 1e-12);
  console.log('✓ Vector and matrix property samples passed at runtime');

  const clamp = math.indexOf('function clamp(');
  const fragment = math.slice(math.lastIndexOf('/**', clamp), math.indexOf('\n}', clamp) + 2);
  const named = fragment.replace('value >= min || result === min', 'lower: implies(value < min, result === min)');
  if (named === fragment) throw new Error('Missing MathUtils.clamp endpoint contract');
  const clampFile = join(dir, 'clamp.js');
  for (const broken of [false, true]) {
    const code = broken ? named.replace('result === min', 'result === max') : named;
    writeFileSync(clampFile, code);
    const check = await verify([clampFile], { isolated: true, numericMode: 'float64' });
    if (
      broken
        ? check.diagnostics[0]?.clause !== 'lower' || !check.diagnostics[0].counterexample
        : check.diagnostics.length || !check.verified.includes('clamp')
    )
      throw new Error(`Conditional clamp check failed: ${JSON.stringify(check)}`);
  }
  console.log('✓ MathUtils.clamp verifies and identifies a deliberately wrong endpoint by name');

  for (const [time, expected] of [
    [-5e307, 0.25],
    [0, 0.5],
    [5e307, 0.75],
  ] as const) {
    const file = join(dir, 'LinearInterpolant.js');
    const contract = `* @requires disjointFloat64( this.sampleValues, this.resultBuffer )
     * @requires this.sampleValues.length === 6
     * @requires this.resultBuffer.length === 3
     * @requires this.valueSize === 3
     * @requires i1 === 1
     * @requires Object.is( t0, -1e308 )
     * @requires Object.is( t1, 1e308 )
     * @requires Object.is( t, ${time} )
     * @requires Object.is( this.sampleValues[ 0 ], 0 )
     * @requires Object.is( this.sampleValues[ 3 ], 1 )
     * @ensures result[ 0 ] === ${expected}
     `;
    const annotated = source.replace(
      /\* @requires disjointFloat64(?:(?!\*\/)[^])*(?=\*\/\s*interpolate_\s*\()/,
      contract,
    );
    if (annotated === source) throw new Error('Missing LinearInterpolant contract');
    writeCopy(file, annotated, path);
    const report = await verify([file], { isolated: true, numericMode: 'float64' });
    if (report.diagnostics.length || !report.verified.includes('LinearInterpolant.interpolate_'))
      throw new Error(`Interpolation at ${time} failed: ${JSON.stringify(report)}`);
    console.log(`✓ LinearInterpolant.interpolate_ at ${time} yields ${expected} in component zero`);
  }

  const lightPath = '../src/lights/RectAreaLight.js';
  const light = readFileSync(lightPath, 'utf8');
  const getter = light.replace(
    /\* @snapshot\b(?:(?!\*\/)[^])*(?=\*\/\s*get power\s*\()/,
    `* @requires Object.is( this.intensity, 1e308 )
     * @requires Object.is( this.width, 2 )
     * @requires Object.is( this.height, 0.25 )
     * @ensures Object.is( result, 5e307 * Math.PI )
     `,
  );
  const both = getter.replace(
    /\* @snapshot\b(?:(?!\*\/)[^])*(?=\*\/\s*set power\s*\()/,
    `* @requires Object.is( power, 1e308 )
     * @requires Object.is( this.width, 1e308 )
     * @requires Object.is( this.height, 2 )
     * @ensures Object.is( this.intensity, 0.5 / Math.PI )
     `,
  );
  if (getter === light || both === getter) throw new Error('Missing RectAreaLight power contract');
  const file = join(dir, 'RectAreaLight.js');
  writeCopy(file, both, lightPath);
  const report = await verify([file], { isolated: true, numericMode: 'float64' });
  if (
    report.diagnostics.length ||
    !['RectAreaLight.get.power', 'RectAreaLight.set.power'].every((name) => report.verified.includes(name))
  )
    throw new Error(`RectAreaLight power checks failed: ${JSON.stringify(report)}`);
  console.log('✓ RectAreaLight power getter and setter preserve the two finite overflow cases');
  const vectorFile = '../src/math/Vector2.js';
  const vectors = await verifyWithAssumptions([vectorFile], { isolated: true, numericMode: 'float64' });
  deepStrictEqual(vectors.diagnostics, []);
  const fields = vectors.assumptions.find((item) => item.name === 'Vector2.copy')?.fields;
  deepStrictEqual(fields, [
    { root: 'this', read: [], write: ['x', 'y'] },
    { root: 'v', read: ['x', 'y'], write: [] },
  ]);
  const { Vector2 } = await import(pathToFileURL(vectorFile).href);
  const target = new Vector2();
  for (const v of [Object.freeze(new Vector2(1, 2)), target]) {
    for (const requirement of fields) assertDataFields(requirement.root === 'this' ? target : v, requirement);
    target.copy(v);
  }
  console.log('✓ Vector2.copy field requirements accept a frozen source and an in-place copy');

  // Runtime counterexamples on the pinned fork. A nonzero vector has angle
  // zero to itself. Both lengths are exact here, but the product of their
  // squares underflows or overflows before the square root.
  for (const Vector of [Vector2, Vector3]) {
    for (const x of [2 ** -300, 2 ** 300]) {
      const v = new Vector(x);
      deepStrictEqual(v.length(), x);
      deepStrictEqual(v.lengthSq() * v.lengthSq(), x < 1 ? 0 : Infinity);
      deepStrictEqual(v.angleTo(v), Math.PI / 2);
    }
  }
  console.log('✓ Vector2 and Vector3 return a right angle for identical nonzero vectors at extreme scales');

  // Both neighbours are exact safe integers. Rounding log2 to 49 leaves
  // the floor above its input and the ceiling below its input.
  const power = 2 ** 49;
  deepStrictEqual(floorPowerOfTwo(power - 1), power);
  deepStrictEqual(ceilPowerOfTwo(power + 1), power);
  console.log('✓ Reproduced incorrect power-of-two bounds immediately below and above 2 ** 49');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// Static methods are excluded from the inventory. Keep this proof as a separate regression.
const urls = await verify(['../src/loaders/LoaderUtils.js'], { isolated: true, numericMode: 'float64' });
deepStrictEqual(urls.diagnostics, []);
deepStrictEqual(urls.verified.includes('LoaderUtils.extractUrlBase'), true);
