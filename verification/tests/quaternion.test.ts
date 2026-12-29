/* oxlint-disable no-underscore-dangle -- Three.js notification and backing fields */
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, afterAll } from 'vitest';
import { verifyWithAssumptions } from '@verifyscript/core';
const dir = mkdtempSync(join(tmpdir(), 'permissions-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const options = { isolated: true, numericMode: 'float64' } as const;
const path = join(dir, 'vector.js');
function write(source: string) {
	writeFileSync(path, source);
	return [path];
}
const check = (text: string) => verifyWithAssumptions(write(text), options);
test('fork Quaternion replacement may preserve or invalidate the set postcondition', async () => {
	const file = resolve('../src/math/Quaternion.js');
	const js = readFileSync(file, 'utf8');
	const start = js.indexOf('set( x, y, z, w ) {');
	const method = js.slice(js.lastIndexOf('/**', start), js.indexOf('}', start) + 1);
	const adapted =
		'class Quaternion {\n' +
		method.replace('preservesState( this._onChangeCallback )', 'writesOnly(this._onChangeCallback, this.count)') +
		' _onChangeCallback(){const q=this; q.count=1;} }';
	expect((await check(adapted)).diagnostics).toEqual([]);
	expect((await check(adapted.replace('q.count=1', 'q._x=9'))).diagnostics[0].message).toContain('Undeclared callback');
	const { Quaternion } = await import(pathToFileURL(file).href);
	const q = new Quaternion();
	q._onChange(() => {
		q.count = 1;
	});
	q.set(1, 2, 3, 4);
	expect(q._x).toBe(1);
	expect(q.count).toBe(1);
	q._onChange(() => {
		q._x = 9;
	});
	q.set(1, 2, 3, 4);
	expect(q._x).toBe(9);
});
