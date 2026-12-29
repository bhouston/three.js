import { expect, test } from 'vitest';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const load = (name: string) => import(pathToFileURL(resolve('../src/math', name + '.js')).href);
test('fork Box3 target sharing mutates either endpoint', async () => {
	const { Box3 } = await load('Box3');
	const { Vector3 } = await load('Vector3');
	const { Sphere } = await load('Sphere');
	for (const key of ['min', 'max']) {
		const b = new Box3(new Vector3(), new Vector3(4, 0, 0));
		const before = b[key].x;
		b.getBoundingSphere(new Sphere(b[key]));
		expect(b[key].x).not.toBe(before);
	}
});
