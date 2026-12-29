import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { compile } from '@verifyscript/core';

test('a generic step consumes Three.js update ranges, including a zero count', async () => {
  const path = pathToFileURL(resolve('../src/core/BufferAttribute.js')).href;
  const { BufferAttribute } = await import(/* @vite-ignore */ path);
  const attribute = new BufferAttribute(new Float32Array(30), 3);
  attribute.addUpdateRange(0, 3);
  attribute.addUpdateRange(6, 0);
  attribute.addUpdateRange(9, 12);

  // This synthetic consumer uses a record built from each update range.
  // The growth proof covers every count, independently of the fork's inputs.
  const source = `
    function twice<T>(advance: GrowingStep<T>, index: bigint, range: T): bigint
      ensures result > index + 1n;
    { return advance(advance(index, range), range); }

    function next(index: bigint, range: { readonly count: bigint }): bigint {
      return index + range.count * range.count + 1n;
    }

    export function reserve(index: bigint, count: bigint): bigint
      ensures result > index + 1n;
    { return twice(next, index, { count: count }); }
  `;
  const dir = mkdtempSync(join(tmpdir(), 'verifyscript-three-step-'));
  try {
    const file = join(dir, 'ranges.vts');
    writeFileSync(file, source);
    const result = await compile([file], { checkedExports: true });
    expect(result.diagnostics).toEqual([]);
    const { reserve } = await import(
      /* @vite-ignore */ 'data:text/javascript,' + encodeURIComponent(result.outputs[0].javascript)
    );
    const positions = [];
    for (const { start, count } of attribute.updateRanges) {
      positions.push(reserve(BigInt(start), BigInt(count)));
    }
    expect(positions).toEqual([20n, 8n, 299n]);

    writeFileSync(file, source.replace('range.count + 1n', 'range.count'));
    const bad = await compile([file]);
    expect(bad.outputs).toEqual([]);
    expect(bad.diagnostics[0]).toMatchObject({
      message: expect.stringContaining('Callback obligation failed: next'),
      counterexample: { 'range.count': '0' },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
