# ReSTIRNode against ThreeRT

Renders the same scene files with `ReSTIRNode` and with [ThreeRT](https://github.com/meshy-dev/ThreeRT), and compares both in linear light with ThreeRT's unbiased offline render.

The scripts use ThreeRT's scene API and its three.js adapter, so they run inside a ThreeRT checkout (written against `05266768a57a`):

```sh
# in the ThreeRT checkout
cp -r <three.js>/test/benchmarks/threert tools/restir
npm ci --ignore-scripts && ( cd renderer && cargo build --release )
npm install --prefix /tmp/bvh --ignore-scripts --legacy-peer-deps three-mesh-bvh@0.10.1
export THREE_DIR=<three.js> BVH_DIR=/tmp/bvh

node tools/bundle-game.ts tools/restir/room.ts
node tools/restir/rt.ts out/cmp/room out/bundles/room.js 2 0 ref:1024 ref
node tools/restir/rt.ts out/cmp/room out/bundles/room.js 2 120 live rt-hw
node tools/restir/rt.ts out/cmp/room out/bundles/room.js 2 0 time rt-hw
THREERT_MERGED=1 node tools/restir/rt.ts out/cmp/room out/bundles/room.js 2 120 live rt-sw
node tools/restir/pr.ts out/cmp/room tools/restir/room.ts pr-full "frames=120&seconds=5"
python3 tools/restir/metrics.py out/cmp/room -0.678 ref.a.raw pr-full rt-hw rt-sw
```

- `room.ts`: the "Original Room" of `webgpu_lights_restir`, with its moving lamps. ThreeRT's own `scenes/*.ts` work too; pass `-` as the time for still scenes.
- `page.ts`: the pipeline of `webgpu_lights_restir` for a ThreeRT scene. Query: `scale`, `down`, `reuse=0`, `history`, `clamp`, `cell`, `specularRadius`, `frames`, `seconds` (throughput), `output` (a stage of the pipeline), `curve` (warm-up).
- `pr.ts`: bundles `page.ts` with a scene and runs it in Chrome. `rt.ts`: runs ThreeRT. `THREERT_MERGED=1` selects the software BVH and the browser's limits.
- `metrics.py`: ΔE76, ΔE76 of 8 × 8 pixel averages (bias without the noise), brightness and flicker (ΔE76 between images 8 frames apart). Needs numpy and Pillow.

Take timings one at a time on an idle GPU.
