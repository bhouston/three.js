import { readFileSync } from 'node:fs';
import * as math from '../../src/math/MathUtils.js';
import { Box2 } from '../../src/math/Box2.js';
import { Box3 } from '../../src/math/Box3.js';
import { Vector2 } from '../../src/math/Vector2.js';
import { Vector3 } from '../../src/math/Vector3.js';
const source = readFileSync(new URL('../../src/math/MathUtils.js', import.meta.url), 'utf8');
function midpoint(name, args, expected) {
  const start = source.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('Missing ' + name);
  const body = source.slice(start, source.indexOf('\n}', start) + 2);
  const params = body
    .slice(body.indexOf('(') + 1, body.indexOf(')'))
    .split(',')
    .map((s) => s.trim());
  const span = name === 'mapLinear' ? 1e200 : 1e308;
  const tags = params.map((p) => ' * @param {number} ' + p).join('\n');
  const condition = args(span)
    .map((x, i) => params[i] + ' === ' + x)
    .join(' && ');
  return {
    name,
    accepts: (x) => x > 0 && x / 2 > 0 && (x / 2) * 2 === x,
    // oxlint-disable-next-line import/namespace -- functions are picked by name
    holds: (x) => math[name](...args(x)) === expected(x),
    symbolic: {
      parameter: params[name === 'inverseLerp' ? 1 : 2],
      source: `/**
${tags}
 * @requires ${condition}
 * @ensures result === ${expected(span)}
 */
${body}`,
    },
  };
}
export const properties = [
  midpoint(
    'mapLinear',
    (x) => [x / 2, 0, x, 0, x],
    (x) => x / 2,
  ),
  midpoint(
    'inverseLerp',
    (x) => [-x, x, 0],
    () => 0.5,
  ),
  ...['smoothstep', 'smootherstep'].map((name) =>
    midpoint(
      name,
      (x) => [0, -x, x],
      () => 0.5,
    ),
  ),
  ...[
    [Box2, Vector2],
    [Box3, Vector3],
  ].map(([Box, Vector]) => ({
    name: Box.name + '.getCenter',
    accepts: Number.isFinite,
    holds: (x) => {
      const p = new Vector(x, 0, 0);
      return new Box(p, p.clone()).getCenter(new Vector()).x === x;
    },
  })),
  {
    name: 'Vector3.lerp endpoint cancellation',
    accepts: Number.isFinite,
    holds: (x) => new Vector3(x, 0, 0).lerp(new Vector3(1, 0, 0), 1).x === 1,
  },
];
