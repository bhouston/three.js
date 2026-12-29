// Runs methods of the pinned Three.js fork in Node. The verifier is not involved.
import { pathToFileURL } from 'node:url';
import { expect, test, vi } from 'vitest';

const load = (name: string) => import(pathToFileURL('../src/' + name + '.js').href);

test('the pinned ImageBitmapLoader publishes an in-flight decode after fetch abort', async () => {
  const { ImageBitmapLoader } = await load('loaders/ImageBitmapLoader');
  const { Cache } = await load('loaders/Cache');
  let decoded!: (bitmap: object) => void;
  let started!: () => void;
  const decoding = new Promise<void>((resolve) => {
    started = resolve;
  });
  const bitmap = {};
  let signal!: AbortSignal;
  const url = 'fixture.png',
    key = 'image-bitmap:' + url;
  const previous = Cache.enabled;
  try {
    Cache.enabled = true;
    vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
      signal = options.signal!;
      return { blob: async () => new Blob() };
    });
    vi.stubGlobal(
      'createImageBitmap',
      () =>
        new Promise<object>((resolve) => {
          decoded = resolve;
          started();
        }),
    );
    const loader = new ImageBitmapLoader();
    const pending = loader.loadAsync(url);
    await decoding;
    expect(signal.aborted).toBe(false);
    loader.abort();
    expect(signal.aborted).toBe(true);
    decoded(bitmap);
    expect(await pending).toBe(bitmap);
    expect(Cache.get(key)).toBe(bitmap);
  } finally {
    vi.unstubAllGlobals();
    Cache.remove(key);
    Cache.enabled = previous;
  }
});

test('fork restores the borrowed renderer context once when render throws', async () => {
  const { default: Pipeline } = await load('renderers/common/DirectRenderPipeline');
  const original = {},
    borrowed = {},
    error = new Error('render');
  for (const fail of [true, false]) {
    const writes: object[] = [];
    let current = original;
    const renderer = {
      get contextNode() {
        return current;
      },
      set contextNode(value) {
        current = value;
        writes.push(value);
      },
      getOutputRenderTarget: () => null,
      xr: { enabled: false },
      toneMapping: 2,
      outputColorSpace: 'test',
      dithering: true,
      render() {
        expect(current).toBe(borrowed);
        if (fail) throw error;
      },
    };
    const run = () =>
      Pipeline.prototype.render.call(
        {
          renderer,
          _update() {},
          _getBackgroundNode: () => null,
          _contextNode: borrowed,
          _contextData: { onBeforePipelineCallbacks: [], onAfterPipelineCallbacks: [] },
        },
        {},
        {},
      );
    if (fail) expect(run).toThrow(error);
    else run();
    expect(writes).toHaveLength(2);
    expect(writes[0]).toBe(borrowed);
    expect(writes[1]).toBe(original);
    expect(renderer).toMatchObject({ toneMapping: 2, outputColorSpace: 'test', dithering: true });
  }
});
