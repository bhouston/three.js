import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { test, expect, afterAll } from 'vitest';
import { verify } from '@verifyscript/core';
const dir = mkdtempSync(join(tmpdir(), 'js-branches-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
function check(text: string) {
	const file = join(dir, 'entry.js');
	writeFileSync(file, text);
	return verify([file], { isolated: true, numericMode: 'float64' });
}
const math = resolve('../src/math');
const imported = (name: string) =>
	'import { ' + name + " } from './" + relative(dir, join(math, name + '.js')).replaceAll('\\', '/') + "';";
test('checks actual getCenter calls on the fork with shared and fresh storage', async () => {
	for (const n of [2, 3]) {
		const box = 'Box' + n,
			v = 'Vector' + n;
		const empty = ['x', 'y', 'z']
			.slice(0, n)
			.map((k) => 'old(b.max.' + k + ') < old(b.min.' + k + ')')
			.join(' || ');
		const valid = ['min', 'max']
			.flatMap((bound) => ['x', 'y', 'z'].slice(0, n).map((k) => '!Number.isNaN(b.' + bound + '.' + k + ')'))
			.join(' && ');
		const coordinates = ['x', 'y', 'z']
			.slice(0, n)
			.map((k) => `  * @ensures Object.is(result.${k}, (${empty}) ? 0 : (old(b.min.${k}) + old(b.max.${k})) * 0.5)`)
			.join('\n');
		const result = await check(`${imported(box)}
 ${imported(v)}
 class Caller {
 /** @param {${box}} b
  * @param {${v}} target
  * @requires ${valid}
  * @ensures result === target
${coordinates}
  */
 center(b,target){return b.getCenter(target);}
 /** @param {${box}} b
  * @requires ${valid}
  * @ensures result !== b.min
  * @ensures result !== b.max
${coordinates}
  */
 fresh(b){return b.getCenter(new ${v}());}
 }`);
		expect(result).toEqual({ verified: ['Caller.center', 'Caller.fresh'], diagnostics: [] });
	}
});
test('exercises the original Box3.getBoundingSphere caller', async () => {
	const result = await check(`${imported('Box3')}
 ${imported('Sphere')}
 class Caller{
 /** @param {Box3} b
  * @param {Sphere} target
  * @ensures result === target
  */
 sphere(b,target){return b.getBoundingSphere(target);}
 }`);
	expect(result.diagnostics[0]?.message).toBe("Unknown or unsupported variable '_vector'");
});
test('follows Vector3 clone and the two-coordinate set overload', async () => {
	const result = await check(`${imported('Vector3')}
 class Caller{
 /** @param {Vector3} v
  * @ensures result !== v
  * @ensures Object.is(result.z,old(v.z))
  * @ensures result.x === 3
  */
 clone(v){let out;out=v.clone();return out.set(3,2);}
 }`);
	expect(result).toEqual({ verified: ['Caller.clone'], diagnostics: [] });
});
