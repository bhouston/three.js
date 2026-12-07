# Panel atlas and final gather against single-bounce truth

**In this room, the atlas-only estimate is more accurate and steadier than the default final gather. Replacing two-band projection with probe-normal cosine weighting recovers most of the difference on the same probe-covered interiors.**

The panel demo has two ways to estimate incoming diffuse light at a receiver. **Atlas only** interpolates the irradiance accumulated by cosine rays at nearby world-space atlas texels. **Final gather** traces new rays from screen probes, stores two spherical harmonic bands, and interpolates the probes in screen space. It falls back to the atlas where probe weights are low. Both paths use the same atlas when a ray hits a surface, and both run the same screen reprojection and reconstruction.

## Reference and controls

The test keeps the emissive room geometry, camera, and emissive radiance. The sky is black and every surface has zero diffuse reflectance. A path contributes when it goes from the camera to a receiver, scatters once, then reaches an emissive face with unobstructed visibility. Black reflectance suppresses every longer diffuse path in both estimators. The measured signal is linear incident irradiance divided by π before multiplying by the receiver albedo. The beauty view of this control scene would be mostly black. Directly viewed emitters are excluded from the scores.

The independent CPU reference intersects the exact box faces and samples visible emissive faces by area, with geometry factors and shadow rays. As a unit check, the reference returned 0.554226 for a black plane centered one unit below a square of side two and unit radiance at 262,144 samples. The analytic value of irradiance divided by π is 0.554126.

Two probe-only diagnostics turn off atlas fallback after tracing the same probe rays. One retains the production two-band projection. The other integrates each ray with its exact cosine at the probe normal. A third diagnostic uses the cosine result with the standard fallback. These normals match the receiving normal on the planar faces, which makes the cosine variant useful for isolating projection error in this room. It is a scalar irradiance calculation, so it cannot reorient compressed lighting to arbitrarily different normals.

For coincident probe and receiver normals, the two-band kernel is approximately 0.25 + 0.5 cos θ, where θ is the ray angle from the surface normal. It gives the correct hemisphere integral for constant incoming radiance. It also overweights grazing light and underweights near-normal light. The exact cosine kernel is cos θ. Both diagnostics retain the same placement, ray intersections, visibility tolerances, and temporal and spatial reconstruction.

## Results

Chrome on Apple M3 hardware WebGPU, 320 × 180, 2,048 completed frames per setting. The CPU reference uses 8,192 samples per pixel. The atlas uses the example's 32,768-texel update budget. The final gather traces 19,520 rays in the captured frame under its default budget. The metric is summed absolute linear RGB error divided by the sum of reference RGB. The final column measures change between consecutive frames in a separate, 24-frame settled interval.

| Setting | Interior error | Edge error | Interior mean, % of truth | Frame change |
| --- | ---: | ---: | ---: | ---: |
| Atlas only | **12.49%** | 65.88% | 97.12% | 0.06% |
| Atlas only, sharing disabled | 22.21% | 69.88% | 106.06% | 0.20% |
| Final gather, default | 26.17% | 67.12% | 87.44% | 0.41% |
| Final gather, probe-normal cosine diagnostic | 14.09% | 70.18% | 94.12% | 0.42% |
| Probes only, two bands | 27.45% | 71.42% | 86.01% | 0.42% |
| Probes only, probe-normal cosine | 15.33% | 74.47% | 92.68% | 0.44% |

The common full-probe-coverage mask contains **98.30% of interior pixels** and **83.33% of edge pixels**. On that mask the atlas-only, default final gather, probe-only two-band, and probe-only cosine variants have interior errors of **12.20%, 26.06%, 26.06%, and 13.77%**, respectively. Cosine with the standard fallback also scores **13.77%** on that mask. Thus the gather's extra interior error is mostly present where probe coverage is already adequate. It shrinks when the probe projection changes while probe placement, rays, and reconstruction stay fixed. On the floor, the default gather delivers 80.63% of reference irradiance on average. Probe-only cosine raises that to 96.98%. The two-band probe result gives the almost unlit divider mean irradiance divided by π of 0.001433. Probe-only cosine gives 0.000031 and the reference 0.000118.

Edge errors remain large with every option. Only 223 of the 2,742 scored edge pixels touch an emitter in the reference surface labels, yet those pixels account for 60.0% of the edge reference signal. The 2,048- and 8,192-sample references differ by 2.17% on interiors and 26.21% on all edges. Without emitter-adjacent pixels the reference edge difference falls to 1.17%. These close emitter and receiver boundaries are sensitive to atlas texel size, ray origin offset, probe spacing, and screen reconstruction. Excluding that group changes edge errors to 30.34% for atlas-only and 38.72% for the default gather. This fixture isolates first-hit emissive transport on planar surfaces. The result can differ with additional bounces, different materials, or motion.

![Single-bounce irradiance, atlas only, default final gather, and the cosine diagnostic](results/panel-single-bounce.webp)

The captures share an exposure. Directly visible emitters use a common gray in the images and are excluded from scoring.

## Next experiment

Use a probe-normal cosine term for closely aligned receivers and test a higher-order directional representation for receivers that need reorientation. Check a curved or beveled fixture and moving lights before choosing a production filter. For the separate boundary problem, compare full-resolution lookup with the downsampled screen reconstruction and sweep atlas texel size and the ray origin offset around a near-contact emitter. Turning off atlas sharing raised first-bounce error here, so its quality effect needs to be measured separately from the probe projection.

## Reproduce

```sh
PUPPETEER_EXECUTABLE_PATH="/path/to/Chrome" node test/benchmarks/panel-gi.js \
  --stage=single-bounce --frames=2048 --stability-frames=24 \
  --output=/tmp/three-panel-single-bounce
```

The runner saves the CPU reference, linear GPU captures for each setting, and `single-bounce.json` with per-surface, interior, and edge scores. Probe-only images record the reconstructed probe blend factor as coverage. The common mask uses a factor of at least 0.99 so every estimator is scored on the same pixels wherever the production gather can rely on probes alone.
