import { cpSync, readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, test, expect } from 'vitest';
import { verify } from '@verifyscript/core';

const dir = mkdtempSync(join(tmpdir(), 'error-methods-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const options = { numericMode: 'float64', isolated: true } as const;
test('pinned Box2.getCenter with a named, independent two-axis postcondition', async () => {
	const math = '../src/math';
	cpSync(math, dir, { recursive: true });
	const path = join(dir, 'Box2.js');
	const source = readFileSync(path, 'utf8');
	const marker = ' */\n\tgetCenter( target )';
	expect(source).toContain(marker);
	for (const [a, b, budget, pass] of [
		['1', '1.0000000000000002', '1.1102230246251565e-16', true],
		['1', '1.0000000000000002', '0', false],
		['0', '5e-324', '0', false],
		['1e308', '1e308', '1', false],
		['-1e308', '-1e308', '1', false],
	] as const) {
		const annotated = source.replace(
			marker,
			` * @requires Object.is(this.min.x,${a}) && Object.is(this.max.x,${b})
 * @requires Object.is(this.min.y,0) && Object.is(this.max.y,0)
 * @ensures horizontal: withinMidpoint(target.x,old(this.min.x),old(this.max.x),${budget})
 * @ensures vertical: withinMidpoint(target.y,old(this.min.y),old(this.max.y),0)
${marker}`,
		);
		writeFileSync(path, annotated);
		const report = await verify([path], options);
		if (pass) {
			expect(report.diagnostics).toEqual([]);
			expect(report.verified).toContain('Box2.getCenter');
		} else {
			expect(report.diagnostics[0], a).toMatchObject({ clause: 'horizontal', message: 'Postcondition failed' });
			expect(report.diagnostics[0]?.counterexample).toBeDefined();
		}
	}
	// Five isolated verifications of all of Box2.js; the cost grows with every
	// newly supported Three.js method and exceeded 60 s on CI (#214).
}, 180_000);
