# GI Explainer Videos — Production Plan

Dec 7, 2026 · @Ben Houston

Three explainer videos, one per GI system, each built from the existing three.js examples on Sponza. Each of the other tabs is a standalone brief for one agent. Every agent reads this Overview first, then its own tab.

## Shared arc

All three videos follow the same skeleton so they can be compared (or intercut into a fourth comparison video later). Each tab reorders within this where the algorithm demands it.

1. **Cold open** — the final result with the sun moving.
2. **The problem** — direct only, and why screen space alone isn't enough.
3. **Scene representation** — cards / surfels / voxels.
4. **Light injection** — getting direct light into that representation.
5. **Indirect gather** — how light is collected from the representation.
6. **Multi-bounce** — feeding results back in.
7. **Resolve to screen** — gather, denoise, upsample, temporal.
8. **Dynamics** — time of day, latency.
9. **Where it breaks** — honest failure modes.
10. **Final beauty pass.**

## Sponza shot list

Use these named shots in every video so the three line up.

- **A · Atrium wide** — ground floor looking down the long axis. Sun patch on the floor plus bounce on the walls.
- **B · Drapes** — close on the coloured curtains. Colour bleeding.
- **C · Gallery** — upper colonnade, mostly indirectly lit. The GI-only region.
- **D · Overhead cutaway** — high and outside-in, for drawing the representation (cards, surfels, voxels) as 3D overlays.
- **E · Dark arch** — under the gallery, enclosed. Where noise and leaking show up.

**Sun states:** noon (sun on floor), afternoon (sun on a wall), low sun (sun only on the upper gallery, strongest bounce), sky-only (sun below horizon).

## Example contract

Every agent adds the same control surface to its example so capture can be scripted.

```ts
type ShotId = 'A' | 'B' | 'C' | 'D' | 'E';

type DebugControls = {
  view: string;               // system-specific debug view id, e.g. 'cards', 'surfel-grid', 'cone-debug'
  shot: ShotId;
  sunElevationDeg: number;    // drives time of day
  sunAzimuthDeg: number;
  freezeGI: boolean;          // stop GI updates, keep last result
  resetHistory: () => void;   // clear caches/accumulation to show convergence from zero
  step: (frames: number) => void; // fixed-dt deterministic stepping
  compare?: { left: string; right: string; split: number }; // wipe between two views
};
```

- Mirror these as URL params (`?view=`, `?shot=`, `?sun=`) so a capture script can drive them.
- A `pickPixel(x, y)` hook for the per-pixel ray/cone/probe visualizations.
- Labels as an HTML overlay, not baked into the render.

## Capture pipeline

- **Theatre.js** for camera and sun keyframes — don't hand-roll a sequencer; it has a timeline editor and drives three.js objects directly.
- **Offline capture:** Playwright loads the example, steps frames deterministically, grabs each canvas frame as PNG, ffmpeg encodes. No dropped frames, and slow debug views (ray visualizations) still come out smooth.
- **Motion Canvas** (TypeScript) for the 2D diagram inserts (cones, ray-to-cache lookups, surfel discs), composited in the edit.
- Voiceover written as a timed script; recorded separately.

## Deliverables per agent

1. New debug views in its three.js example, behind the contract above.
2. A Theatre.js sequence (or shot JSON) per segment.
3. Rendered segment clips.
4. A timed voiceover script.

Target length: 6–10 minutes per video.
