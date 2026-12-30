# Matched current-dev comparison studies

These matched runs use the lab tracer and a common reference on NVIDIA RTX 3060 Ti. The configuration and scene subsets are identified in each section. Within-denoiser Δ columns compare the tracer intervention named in the table to that denoiser’s own original input; they do not imply an across-denoiser baseline. Errors are display-space RMSE times 1000.

## Compact tracer comparisons

### FAST noise

Mean of Floor, Motion, Edges, Light switch. Each Δ is relative to Hashed Weyl for the same candidate.

| Candidate | cold.rmse (Hashed Weyl) | Δ FAST spatial | Δ FAST spatio-temporal | still.rmse (Hashed Weyl) | Δ FAST spatial | Δ FAST spatio-temporal | moving.rmse (Hashed Weyl) | Δ FAST spatial | Δ FAST spatio-temporal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 20.3 | -0.6 | -0.3 | 16.8 | -0.3 | -0.3 | 25.2 | -0.2 | -0.2 |
| Input | 57.7 | -0.6 | -0.7 | 57.7 | -0.7 | -0.7 | 57.1 | -0.6 | -0.7 |
| three.js (PR #374) | 12.7 | -0.4 | -0.3 | 8.4 | -0.0 | +0.0 | 29.3 | -0.0 | -0.0 |
| B4 | 29.0 | +0.2 | -0.2 | 8.8 | -0.1 | -0.3 | 44.1 | -0.0 | -0.0 |
| AMD (ladder A7) | 12.1 | -0.2 | -0.2 | 9.4 | -0.2 | -0.2 | 19.2 | -0.1 | -0.1 |
| pmndrs SVGF | 5.8 | -0.2 | -0.1 | 4.5 | -0.1 | -0.1 | 21.5 | -0.1 | -0.0 |
| pmndrs A-SVGF | 6.0 | -0.2 | -0.2 | 4.8 | -0.2 | -0.2 | 7.8 | -0.2 | -0.1 |

### Ray reuse

Mean of Floor, Staircase, Motion, Edges, Light switch, Curved gloss. Each Δ is relative to Ray reuse for the same candidate.

| Candidate | cold.rmse (Ray reuse) | Δ No reuse | still.rmse (Ray reuse) | Δ No reuse | moving.rmse (Ray reuse) | Δ No reuse |
| --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 22.5 | +30.7 | 19.8 | +29.8 | 28.0 | +26.3 |
| Input | 57.9 | +44.5 | 57.9 | +44.5 | 55.9 | +43.4 |
| three.js (PR #374) | 14.6 | +5.7 | 11.3 | +0.2 | 28.7 | +3.4 |
| AMD (ladder A7) | 15.6 | +13.6 | 13.1 | +20.1 | 24.4 | +18.0 |
| pmndrs A-SVGF | 9.0 | -1.2 | 8.0 | -1.6 | 11.5 | -0.3 |
| A-SVGF, noise floor 4 | 8.8 | -1.1 | 7.4 | -1.4 | 11.7 | +0.4 |
| A-SVGF, 3 a-trous passes, noise floor 4 | 9.6 | -1.0 | 7.6 | -1.8 | 12.0 | +0.2 |

## Spread over seeds

rmse as mean ± standard deviation over 8 seeds of the tracer's noise. The largest relative spread, 0.7%, is the threshold for "better" and "worse" in the per-scene tables.

| Candidate | Floor still | Motion still | Staircase still | Spread | Floor moving | Motion moving | Staircase moving | Spread |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.2 ± 0.03 | 16.8 ± 0.04 | 20.1 ± 0.05 | 0.2% | 24.8 ± 0.02 | 27.9 ± 0.01 | 25.9 ± 0.02 | 0.1% |
| three.js (PR #374) | 11.8 ± 0.02 | 7.8 ± 0.01 | 15.5 ± 0.02 | 0.1% | 15.3 ± 0.01 | 27.4 ± 0.02 | 23.0 ± 0.01 | 0.1% |
| AMD (ladder A7) | 13.6 ± 0.03 | 10.2 ± 0.02 | 11.7 ± 0.02 | 0.2% | 20.6 ± 0.01 | 17.7 ± 0.01 | 30.2 ± 0.02 | 0.1% |
| AMD published | 17.1 ± 0.02 | 13.9 ± 0.03 | 13.3 ± 0.03 | 0.2% | 24.5 ± 0.02 | 25.5 ± 0.02 | 30.7 ± 0.02 | 0.1% |
| pmndrs FFX | 14.7 ± 0.03 | 11.1 ± 0.05 | 12.0 ± 0.04 | 0.3% | 21.9 ± 0.02 | 19.1 ± 0.01 | 34.0 ± 0.01 | 0.1% |
| pmndrs SVGF | 6.5 ± 0.03 | 4.8 ± 0.04 | 6.5 ± 0.03 | 0.6% | 9.4 ± 0.01 | 19.4 ± 0.02 | 15.6 ± 0.02 | 0.1% |
| pmndrs A-SVGF | 6.8 ± 0.04 | 5.3 ± 0.05 | 6.9 ± 0.04 | 0.7% | 8.7 ± 0.01 | 7.9 ± 0.02 | 11.4 ± 0.02 | 0.1% |
| pmndrs recurrent | 11.0 ± 0.03 | 7.6 ± 0.04 | 9.8 ± 0.03 | 0.4% | 14.9 ± 0.01 | 13.2 ± 0.01 | 16.5 ± 0.01 | 0.1% |
| B4 | 10.6 ± 0.01 | 9.7 ± 0.03 | 8.8 ± 0.02 | 0.2% | 19.8 ± 0.01 | 35.1 ± 0.02 | 37.8 ± 0.07 | 0.1% |

### Error split into noise and bias

Over Floor, Motion and Staircase at the last still frame and three frames of the loop. Noise is what changes with the seed, bias is what stays (blur, lag, lost light, ghosting). Squares add: error² = noise² + bias². The input has no denoiser bias; differences between its estimated noise and error indicate estimator uncertainty.

| Candidate | Still error | Still noise | Still bias | Moving error | Moving noise | Moving bias |
| --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 19.5 | 3.1 | 19.3 | 24.9 | 5.5 | 24.3 |
| Input | 58.1 | 60.7 | 0.0 | 57.5 | 60.0 | 0.0 |
| three.js (PR #374) | 12.2 | 3.9 | 11.6 | 21.4 | 8.2 | 19.7 |
| AMD (ladder A7) | 11.9 | 3.3 | 11.5 | 23.3 | 5.0 | 22.8 |
| AMD published | 14.8 | 4.5 | 14.1 | 26.7 | 7.0 | 25.8 |
| pmndrs FFX | 12.7 | 5.7 | 11.3 | 26.5 | 7.4 | 25.4 |
| pmndrs SVGF | 6.0 | 3.8 | 4.6 | 14.7 | 3.9 | 14.2 |
| pmndrs A-SVGF | 6.4 | 4.2 | 4.8 | 9.1 | 4.9 | 7.7 |
| pmndrs recurrent | 9.6 | 6.0 | 7.4 | 14.4 | 6.4 | 12.9 |
| B4 | 9.6 | 10.4 | 0.0 | 33.6 | 8.5 | 32.5 |

## Cards

### Card: constant

| Candidate | still rmse | moving rmse | still brightness | moving brightness | still sharpness | still fireflies | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 5.1 | 2.7 | 0.99 | 0.99 | 0.96 | 0 | 0 |
| Input | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B1 | 0.0 | 9.3 | 1.00 | 0.99 | 1.00 | 0 | 0 |
| B2 | 0.0 | 10.9 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B3 | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B4 | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B5 | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A1 | 0.1 | 0.8 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A2 | 0.1 | 1.1 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A3 | 0.1 | 1.1 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A4 | 0.1 | 1.1 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A5 | 0.1 | 1.3 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A6 | 0.1 | 1.3 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A7 | 0.7 | 1.6 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| three.js (PR #374) | 2.1 | 1.6 | 1.00 | 1.00 | 0.98 | 0 | 0 |
| AMD (ladder A7) | 0.7 | 1.6 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| AMD published | 1.1 | 6.3 | 1.00 | 0.99 | 0.99 | 0 | 0 |
| pmndrs FFX | 0.7 | 1.4 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| pmndrs SVGF | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| pmndrs A-SVGF | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| pmndrs recurrent | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |

### Card: clean

| Candidate | still rmse | moving rmse | still brightness | moving brightness | still sharpness | still fireflies | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 13.6 | 16.2 | 0.99 | 1.02 | 0.41 | 0 | 0 |
| Input | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B1 | 0.0 | 40.5 | 1.00 | 0.93 | 1.00 | 0 | 820 |
| B2 | 0.0 | 31.0 | 1.00 | 1.11 | 1.00 | 0 | 0 |
| B3 | 0.0 | 28.2 | 1.00 | 1.11 | 1.00 | 0 | 0 |
| B4 | 0.0 | 22.4 | 1.00 | 1.03 | 1.00 | 0 | 0 |
| B5 | 0.0 | 21.2 | 1.00 | 1.02 | 1.00 | 0 | 0 |
| A1 | 0.7 | 16.0 | 0.99 | 0.97 | 0.99 | 0 | 0 |
| A2 | 0.7 | 16.8 | 0.99 | 0.97 | 0.99 | 0 | 0 |
| A3 | 0.7 | 16.8 | 0.99 | 0.97 | 0.99 | 0 | 0 |
| A4 | 0.7 | 16.8 | 0.99 | 0.97 | 0.99 | 0 | 0 |
| A5 | 4.8 | 17.2 | 0.99 | 0.97 | 0.87 | 0 | 0 |
| A6 | 6.5 | 15.5 | 0.99 | 0.97 | 0.78 | 0 | 0 |
| A7 | 7.9 | 16.6 | 0.99 | 0.97 | 0.70 | 0 | 0 |
| three.js (PR #374) | 12.8 | 15.8 | 0.99 | 1.02 | 0.47 | 0 | 0 |
| AMD (ladder A7) | 7.9 | 16.6 | 0.99 | 0.97 | 0.70 | 0 | 0 |
| AMD published | 7.9 | 17.4 | 0.98 | 0.96 | 0.70 | 0 | 0 |
| pmndrs FFX | 7.1 | 17.0 | 1.00 | 0.99 | 0.75 | 0 | 0 |
| pmndrs SVGF | 1.8 | 11.3 | 1.00 | 1.02 | 1.00 | 0 | 0 |
| pmndrs A-SVGF | 2.1 | 10.1 | 1.00 | 1.01 | 1.00 | 0 | 0 |
| pmndrs recurrent | 11.0 | 15.8 | 1.00 | 1.01 | 0.61 | 0 | 0 |

### Card: known noise

| Candidate | still rmse | moving rmse | still brightness | moving brightness | still sharpness | still fireflies | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 127.2 | 139.6 | 0.48 | 0.44 | 0.48 | 0 | 0 |
| Input | 230.9 | 230.8 | 1.00 | 1.00 | 0.77 | 0 | 0 |
| B1 | 28.3 | 31.9 | 1.00 | 0.99 | 0.99 | 0 | 0 |
| B2 | 28.2 | 14.7 | 1.00 | 0.99 | 0.99 | 0 | 0 |
| B3 | 28.2 | 12.8 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| B4 | 28.2 | 13.0 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| B5 | 29.7 | 14.6 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| A1 | 29.3 | 32.9 | 0.99 | 1.00 | 0.99 | 0 | 0 |
| A2 | 29.3 | 15.5 | 0.99 | 0.99 | 0.99 | 0 | 0 |
| A3 | 29.3 | 15.5 | 0.99 | 0.99 | 0.99 | 0 | 0 |
| A4 | 29.3 | 15.5 | 0.99 | 0.99 | 0.99 | 0 | 0 |
| A5 | 11.0 | 10.1 | 0.98 | 0.98 | 0.94 | 0 | 0 |
| A6 | 11.2 | 10.9 | 0.98 | 0.97 | 0.93 | 0 | 0 |
| A7 | 11.0 | 11.3 | 0.97 | 0.97 | 0.91 | 0 | 0 |
| three.js (PR #374) | 13.7 | 48.7 | 1.04 | 0.99 | 0.97 | 0 | 0 |
| AMD (ladder A7) | 11.0 | 11.3 | 0.97 | 0.97 | 0.91 | 0 | 0 |
| AMD published | 18.1 | 19.0 | 0.95 | 0.95 | 0.89 | 0 | 0 |
| pmndrs FFX | 15.5 | 13.3 | 1.02 | 1.01 | 0.99 | 0 | 0 |
| pmndrs SVGF | 7.6 | 9.5 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| pmndrs A-SVGF | 5.7 | 9.6 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| pmndrs recurrent | 12.7 | 10.8 | 1.00 | 1.00 | 1.00 | 0 | 0 |

### Card: firefly

| Candidate | still rmse | moving rmse | still brightness | moving brightness | still sharpness | still fireflies | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 3.0 | 1.6 | 0.99 | 0.99 | 0.96 | 0 | 0 |
| Input | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B1 | 1.4 | 5.5 | 1.00 | 0.99 | 1.00 | 0 | 0 |
| B2 | 1.4 | 6.2 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B3 | 1.4 | 0.2 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B4 | 1.4 | 0.2 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| B5 | 1.3 | 0.2 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A1 | 1.3 | 0.8 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A2 | 1.3 | 1.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A3 | 1.3 | 1.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A4 | 1.3 | 1.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| A5 | 0.1 | 1.0 | 1.00 | 0.99 | 1.00 | 0 | 0 |
| A6 | 0.1 | 1.0 | 1.00 | 0.99 | 1.00 | 0 | 0 |
| A7 | 0.8 | 1.2 | 1.00 | 0.99 | 0.99 | 0 | 0 |
| three.js (PR #374) | 1.3 | 1.0 | 1.00 | 1.00 | 0.97 | 0 | 0 |
| AMD (ladder A7) | 0.8 | 1.2 | 1.00 | 0.99 | 0.99 | 0 | 0 |
| AMD published | 1.1 | 3.6 | 0.99 | 0.99 | 0.98 | 0 | 0 |
| pmndrs FFX | 0.5 | 0.9 | 1.00 | 1.00 | 0.99 | 0 | 0 |
| pmndrs SVGF | 0.0 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| pmndrs A-SVGF | 0.1 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |
| pmndrs recurrent | 0.1 | 0.0 | 1.00 | 1.00 | 1.00 | 0 | 0 |

## Tracer

### Production SSR (ray reuse) against rays without reuse: mean of the six scenes, still

| Candidate | still rmse | still large | still brightness | brightness 0 - 0.05 | brightness 0.05 - 0.15 | brightness 0.15 - 0.3 | brightness 0.3 - 0.5 | brightness 0.5 - 1 | still sharpness |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 20.0 | 15.4 | 0.87 | 0.87 | 0.95 | 0.92 | 0.89 | 0.68 | 0.57 |
| Input | 57.9 | 11.0 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 0.93 |
| Mean of 512 frames, float | 5.8 | 2.9 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 0.95 |
| 32 frames, float | 9.8 | 2.9 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 0.95 |
| 32 frames, half float rounded down | 9.9 | 3.2 | 0.98 | 0.99 | 0.99 | 0.99 | 0.98 | 0.99 | 0.94 |
| 32 frames, half float to nearest | 9.9 | 3.0 | 0.99 | 1.00 | 1.00 | 0.99 | 0.99 | 0.99 | 0.95 |
| 32 frames, half float with dither | 9.8 | 2.9 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 0.95 |
| Mean of 512 frames, half float rounded down | 8.9 | 7.0 | 0.93 | 0.94 | 0.94 | 0.93 | 0.93 | 0.93 | 0.92 |
| Mean of 512 frames, half float to nearest | 6.5 | 3.7 | 0.97 | 0.98 | 0.98 | 0.97 | 0.97 | 0.98 | 0.94 |
| Mean of 512 frames, half float with dither | 5.8 | 2.9 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 0.95 |
| three.js (PR #374) | 11.5 | 3.5 | 0.98 | 0.98 | 0.98 | 0.98 | 0.97 | 0.99 | 0.56 |
| three.js, half float to nearest | 11.4 | 3.4 | 0.99 | 0.98 | 0.99 | 0.99 | 0.97 | 1.00 | 0.56 |

### Production SSR (ray reuse) against rays without reuse: brightness per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 0.76 | 0.94 | 0.84 | 0.94 | 0.90 | 0.85 | 0.87 |
| Input | 0.96 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.99 |
| Mean of 512 frames, float | 0.96 | 1.00 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 |
| 32 frames, float | 0.96 | 1.00 | 0.99 | 1.00 | 1.00 | 1.00 | 0.99 |
| 32 frames, half float rounded down | 0.95 | 0.99 | 0.98 | 0.98 | 0.99 | 0.99 | 0.98 |
| 32 frames, half float to nearest | 0.96 | 1.00 | 0.99 | 0.99 | 1.00 | 1.00 | 0.99 |
| 32 frames, half float with dither | 0.96 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.99 |
| Mean of 512 frames, half float rounded down | 0.90 | 0.95 | 0.92 | 0.94 | 0.93 | 0.93 | 0.93 |
| Mean of 512 frames, half float to nearest | 0.94 | 0.98 | 0.97 | 0.97 | 0.98 | 0.98 | 0.97 |
| Mean of 512 frames, half float with dither | 0.96 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.99 |
| three.js (PR #374) | 0.95 | 0.99 | 0.98 | 0.98 | 0.99 | 0.99 | 0.98 |
| three.js, half float to nearest | 0.95 | 0.99 | 0.99 | 0.99 | 1.00 | 0.99 | 0.99 |

### Rays without reuse against their own reference: mean of the six scenes, still

| Candidate | still rmse | still large | still brightness | brightness 0 - 0.05 | brightness 0.05 - 0.15 | brightness 0.15 - 0.3 | brightness 0.3 - 0.5 | brightness 0.5 - 1 | still sharpness |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 49.7 | 45.7 | 0.66 | 0.81 | 0.85 | 0.75 | 0.70 | 0.42 | 0.56 |
| Input | 102.4 | 32.0 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.93 |
| Mean of 512 frames, float | 5.6 | 0.2 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, float | 16.3 | 0.9 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float rounded down | 16.4 | 1.6 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 |
| 32 frames, half float to nearest | 16.3 | 1.1 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float with dither | 16.3 | 0.8 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Mean of 512 frames, half float rounded down | 8.5 | 6.1 | 0.93 | 0.94 | 0.94 | 0.93 | 0.94 | 0.93 | 0.97 |
| Mean of 512 frames, half float to nearest | 6.2 | 2.2 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.99 |
| Mean of 512 frames, half float with dither | 5.6 | 0.2 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| three.js (PR #374) | 11.7 | 2.7 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.99 | 0.57 |
| three.js, half float to nearest | 11.6 | 2.5 | 0.98 | 0.98 | 0.99 | 0.98 | 0.98 | 1.00 | 0.57 |

### Rays without reuse against their own reference: brightness per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 0.49 | 0.80 | 0.58 | 0.79 | 0.66 | 0.62 | 0.66 |
| Input | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Mean of 512 frames, float | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, float | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float rounded down | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 |
| 32 frames, half float to nearest | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float with dither | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Mean of 512 frames, half float rounded down | 0.93 | 0.95 | 0.93 | 0.94 | 0.93 | 0.93 | 0.93 |
| Mean of 512 frames, half float to nearest | 0.98 | 0.98 | 0.98 | 0.98 | 0.97 | 0.98 | 0.98 |
| Mean of 512 frames, half float with dither | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| three.js (PR #374) | 0.98 | 0.99 | 0.97 | 0.97 | 0.98 | 0.98 | 0.98 |
| three.js, half float to nearest | 0.99 | 0.99 | 0.98 | 0.98 | 0.99 | 0.99 | 0.98 |

### Production SSR against its matched reference: mean of the six scenes, still

| Candidate | still rmse | still large | still brightness | brightness 0 - 0.05 | brightness 0.05 - 0.15 | brightness 0.15 - 0.3 | brightness 0.3 - 0.5 | brightness 0.5 - 1 | still sharpness |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 18.7 | 14.7 | 0.88 | 0.87 | 0.95 | 0.93 | 0.90 | 0.68 | 0.60 |
| Input | 57.7 | 10.4 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.97 |
| Mean of 512 frames, float | 3.3 | 0.2 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, float | 8.5 | 0.5 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float rounded down | 8.5 | 1.2 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 |
| 32 frames, half float to nearest | 8.5 | 0.7 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float with dither | 8.5 | 0.5 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Mean of 512 frames, half float rounded down | 7.2 | 6.1 | 0.93 | 0.94 | 0.94 | 0.93 | 0.93 | 0.93 | 0.97 |
| Mean of 512 frames, half float to nearest | 4.2 | 2.1 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.99 |
| Mean of 512 frames, half float with dither | 3.4 | 0.2 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| three.js (PR #374) | 10.1 | 2.0 | 0.99 | 0.98 | 0.98 | 0.98 | 0.98 | 0.99 | 0.59 |
| three.js, half float to nearest | 10.0 | 1.9 | 0.99 | 0.98 | 0.99 | 0.99 | 0.98 | 1.00 | 0.60 |

### Production SSR against its matched reference: brightness per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean |
| --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 0.79 | 0.94 | 0.85 | 0.94 | 0.90 | 0.85 | 0.88 |
| Input | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Mean of 512 frames, float | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, float | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float rounded down | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 |
| 32 frames, half float to nearest | 1.00 | 1.00 | 1.00 | 0.99 | 1.00 | 1.00 | 1.00 |
| 32 frames, half float with dither | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Mean of 512 frames, half float rounded down | 0.93 | 0.94 | 0.93 | 0.94 | 0.93 | 0.93 | 0.93 |
| Mean of 512 frames, half float to nearest | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 | 0.98 |
| Mean of 512 frames, half float with dither | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| three.js (PR #374) | 0.98 | 0.99 | 0.99 | 0.99 | 0.99 | 0.98 | 0.99 |
| three.js, half float to nearest | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 | 0.99 |

### Production SSR: rays per pixel, mean of Floor, Motion, Edges, Light switch

| Candidate | cold rmse | still rmse | moving rmse | moving flicker | moving trail |
| --- | --- | --- | --- | --- | --- |
| three.js dev, 1 ray | 20.3 | 16.8 | 25.2 | 12.7 | 53.8 |
| three.js dev, 2 rays | 13.9 | 11.9 | 20.6 | 11.5 | 47.0 |
| three.js dev, 4 rays where history is missing | 11.8 | 16.0 | 25.0 | 12.6 | 53.7 |
| Input, 1 ray | 57.7 | 57.7 | 57.1 | 78.8 | 82.5 |
| three.js (PR #374), 1 ray | 12.7 | 8.4 | 29.3 | 15.1 | 90.9 |
| B4, 1 ray | 29.0 | 8.8 | 44.1 | 15.9 | 130.9 |
| AMD (ladder A7), 1 ray | 12.1 | 9.4 | 19.2 | 12.5 | 45.3 |
| pmndrs SVGF, 1 ray | 5.8 | 4.5 | 21.5 | 11.9 | 61.1 |
| Input, 2 rays | 43.4 | 43.5 | 43.0 | 58.8 | 60.1 |
| three.js (PR #374), 2 rays | 9.3 | 7.9 | 28.1 | 13.3 | 88.5 |
| B4, 2 rays | 21.3 | 5.8 | 43.6 | 15.3 | 130.5 |
| AMD (ladder A7), 2 rays | 9.7 | 6.3 | 16.9 | 12.1 | 42.1 |
| pmndrs SVGF, 2 rays | 4.6 | 3.7 | 21.2 | 11.5 | 60.7 |
| Input, 4 rays where history is missing | 49.7 | 57.7 | 57.1 | 78.7 | 82.4 |
| three.js (PR #374), 4 rays where history is missing | 8.6 | 8.4 | 29.3 | 15.0 | 90.9 |
| B4, 4 rays where history is missing | 18.5 | 8.6 | 44.0 | 15.6 | 130.8 |
| AMD (ladder A7), 4 rays where history is missing | 9.2 | 9.2 | 19.1 | 12.5 | 45.3 |
| pmndrs SVGF, 4 rays where history is missing | 4.3 | 4.5 | 21.5 | 11.8 | 61.1 |

### Ideal rays: rays per pixel, mean of Floor, Motion, Edges, Light switch

| Candidate | cold rmse | still rmse | moving rmse | moving flicker | moving trail |
| --- | --- | --- | --- | --- | --- |
| three.js dev, 1 ray | 54.2 | 49.4 | 56.3 | 17.7 | 107.9 |
| three.js dev, 5 rays | 23.2 | 19.7 | 29.1 | 12.8 | 63.5 |
| Input, 1 ray | 105.1 | 105.1 | 104.4 | 136.2 | 165.6 |
| three.js (PR #374), 1 ray | 19.4 | 9.8 | 34.1 | 21.6 | 99.9 |
| B4, 1 ray | 58.4 | 17.8 | 46.3 | 19.3 | 132.9 |
| AMD (ladder A7), 1 ray | 27.9 | 32.9 | 41.0 | 14.6 | 88.6 |
| pmndrs SVGF, 1 ray | 6.3 | 5.0 | 21.9 | 12.3 | 61.9 |
| Input, 5 rays | 63.5 | 63.5 | 63.2 | 77.0 | 94.0 |
| three.js (PR #374), 5 rays | 10.0 | 8.2 | 29.9 | 14.3 | 92.2 |
| B4, 5 rays | 32.4 | 7.4 | 44.0 | 16.3 | 130.8 |
| AMD (ladder A7), 5 rays | 12.1 | 10.6 | 21.0 | 12.7 | 48.5 |
| pmndrs SVGF, 5 rays | 4.1 | 3.5 | 21.4 | 11.7 | 61.1 |

### Share of pixels that get the extra rays

| Scene | Cold | Still | Moving |
| --- | --- | --- | --- |
| Edges | 37.50% | 0.00% | 0.90% |
| Floor | 37.50% | 0.00% | 0.38% |
| Light switch | 37.50% | 0.00% | 0.00% |
| Motion | 37.50% | 0.00% | 0.27% |

### Noise of the tracer: mean of Floor, Motion, Edges, Light switch, Δ to Hierarchical Hashed Weyl

#### three.js dev

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 20.3 |  | 16.8 |  | 4.7 | 4.8 | 0.87 |  | 25.2 |  | 12.7 |  | 20.5 |  | 2 |
| FAST spatial | 19.7 | -0.6 | 16.5 | -0.3 | 4.7 | 4.7 | 0.87 | +0.00 | 24.9 | -0.2 | 12.5 | -0.1 | 20.5 | -0.0 | 1 |
| FAST spatio-temporal | 20.0 | -0.3 | 16.5 | -0.3 | 4.7 | 4.7 | 0.87 | +0.00 | 25.0 | -0.2 | 12.6 | -0.1 | 20.5 | -0.0 | 2 |

#### Input

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 57.7 |  | 57.7 |  | 47.0 | 12.5 | 1.00 |  | 57.1 |  | 78.8 |  | 18.1 |  | 338 |
| FAST spatial | 57.0 | -0.6 | 57.0 | -0.7 | 46.8 | 11.9 | 1.00 | +0.00 | 56.5 | -0.6 | 78.9 | +0.1 | 17.5 | -0.7 | 316 |
| FAST spatio-temporal | 57.0 | -0.7 | 57.0 | -0.7 | 46.7 | 12.0 | 1.00 | -0.00 | 56.5 | -0.7 | 79.0 | +0.2 | 17.6 | -0.6 | 318 |

#### three.js (PR #374)

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 12.7 |  | 8.4 |  | 4.6 | 3.0 | 0.99 |  | 29.3 |  | 15.1 |  | 27.0 |  | 500 |
| FAST spatial | 12.3 | -0.4 | 8.4 | -0.0 | 4.6 | 2.9 | 0.99 | -0.00 | 29.3 | -0.0 | 14.9 | -0.2 | 27.0 | +0.0 | 500 |
| FAST spatio-temporal | 12.4 | -0.3 | 8.4 | +0.0 | 4.6 | 3.0 | 0.99 | -0.00 | 29.3 | -0.0 | 14.9 | -0.2 | 27.1 | +0.0 | 500 |

#### B4

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 29.0 |  | 8.8 |  | 7.3 | 1.9 | 1.00 |  | 44.1 |  | 15.9 |  | 34.5 |  | 3003 |
| FAST spatial | 29.2 | +0.2 | 8.7 | -0.1 | 7.2 | 1.9 | 1.00 | -0.00 | 44.0 | -0.0 | 15.9 | -0.0 | 34.5 | -0.0 | 2999 |
| FAST spatio-temporal | 28.9 | -0.2 | 8.5 | -0.3 | 6.9 | 2.0 | 1.00 | -0.00 | 44.0 | -0.0 | 15.9 | -0.0 | 34.5 | -0.0 | 2997 |

#### AMD (ladder A7)

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 12.1 |  | 9.4 |  | 2.8 | 2.9 | 0.94 |  | 19.2 |  | 12.5 |  | 18.2 |  | 4 |
| FAST spatial | 11.9 | -0.2 | 9.2 | -0.2 | 2.8 | 2.9 | 0.94 | +0.00 | 19.0 | -0.1 | 12.5 | -0.1 | 18.1 | -0.1 | 5 |
| FAST spatio-temporal | 12.0 | -0.2 | 9.2 | -0.2 | 2.8 | 2.9 | 0.94 | +0.00 | 19.0 | -0.1 | 12.5 | -0.1 | 18.1 | -0.1 | 5 |

#### pmndrs SVGF

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 5.8 |  | 4.5 |  | 1.1 | 2.6 | 0.99 |  | 21.5 |  | 11.9 |  | 24.9 |  | 265 |
| FAST spatial | 5.6 | -0.2 | 4.4 | -0.1 | 1.1 | 2.5 | 0.99 | +0.00 | 21.5 | -0.1 | 11.8 | -0.1 | 24.9 | -0.0 | 265 |
| FAST spatio-temporal | 5.7 | -0.1 | 4.4 | -0.1 | 1.1 | 2.6 | 0.99 | +0.00 | 21.5 | -0.0 | 11.8 | -0.0 | 24.9 | +0.0 | 265 |

#### pmndrs A-SVGF

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | moving rmse | Δ | moving flicker | Δ | moving boil | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hashed Weyl | 6.0 |  | 4.8 |  | 1.1 | 2.8 | 0.99 |  | 7.8 |  | 6.7 |  | 8.0 |  | 0 |
| FAST spatial | 5.8 | -0.2 | 4.6 | -0.2 | 1.2 | 2.7 | 0.99 | +0.00 | 7.7 | -0.2 | 6.5 | -0.2 | 7.8 | -0.2 | 0 |
| FAST spatio-temporal | 5.8 | -0.2 | 4.6 | -0.2 | 1.1 | 2.7 | 0.99 | +0.00 | 7.7 | -0.1 | 6.5 | -0.2 | 7.9 | -0.1 | 0 |

### Ray reuse under each denoiser: mean of the six scenes against the reference without reuse, Δ to ray reuse

#### three.js dev

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 22.5 |  | 19.8 |  | 6.5 | 5.9 | 0.87 |  | 0.57 |  | 28.0 |  | 14.8 |  | 52.8 |  | 0.60 |  | 2 |
| No reuse | 53.2 | +30.7 | 49.6 | +29.8 | 7.5 | 13.8 | 0.65 | -0.22 | 0.57 | -0.00 | 54.3 | +26.3 | 18.5 | +3.7 | 97.8 | +45.1 | 0.58 | -0.02 | 2 |

#### three.js dev: still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 24.6 | 22.2 | 17.5 | 12.2 | 18.1 | 24.1 | 19.8 |  |  |  |
| No reuse | 53.0 | 46.3 | 45.3 | 43.4 | 55.8 | 53.4 | 49.6 | +29.8 | 0 | 6 |

#### three.js dev: moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 28.0 | 28.0 | 28.1 | 27.1 | 21.5 | 35.1 | 28.0 |  |  |  |
| No reuse | 58.0 | 40.6 | 49.7 | 65.8 | 51.7 | 59.9 | 54.3 | +26.3 | 0 | 6 |

#### Input

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 57.9 |  | 57.9 |  | 47.1 | 12.4 | 0.99 |  | 0.92 |  | 55.9 |  | 76.8 |  | 78.4 |  | 0.92 |  | 812 |
| No reuse | 102.4 | +44.5 | 102.4 | +44.5 | 86.6 | 14.0 | 1.00 | +0.01 | 0.93 | +0.01 | 99.3 | +43.4 | 128.9 | +52.2 | 151.4 | +73.0 | 0.93 | +0.01 | 8689 |

#### Input: still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 64.7 | 52.4 | 58.2 | 47.2 | 61.8 | 63.3 | 57.9 |  |  |  |
| No reuse | 103.3 | 93.2 | 100.7 | 101.2 | 115.4 | 100.7 | 102.4 | +44.5 | 0 | 6 |

#### Input: moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 68.6 | 47.7 | 55.5 | 49.6 | 55.9 | 58.4 | 55.9 |  |  |  |
| No reuse | 109.8 | 85.1 | 97.6 | 105.9 | 104.2 | 93.4 | 99.3 | +43.4 | 0 | 6 |

#### three.js (PR #374)

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 14.6 |  | 11.3 |  | 6.6 | 3.7 | 0.98 |  | 0.57 |  | 28.7 |  | 16.8 |  | 74.4 |  | 0.64 |  | 334 |
| No reuse | 20.3 | +5.7 | 11.5 | +0.2 | 7.4 | 3.5 | 0.98 | -0.00 | 0.59 | +0.01 | 32.2 | +3.4 | 22.7 | +5.9 | 81.0 | +6.6 | 0.67 | +0.03 | 409 |

#### three.js (PR #374): still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 13.4 | 19.1 | 8.7 | 6.8 | 8.2 | 11.5 | 11.3 |  |  |  |
| No reuse | 13.0 | 17.6 | 9.4 | 7.9 | 9.1 | 12.2 | 11.5 | +0.2 | 2 | 4 |

#### three.js (PR #374): moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 17.7 | 26.0 | 27.5 | 19.1 | 55.7 | 26.5 | 28.7 |  |  |  |
| No reuse | 21.1 | 25.2 | 31.2 | 26.1 | 57.8 | 31.6 | 32.2 | +3.4 | 1 | 5 |

#### AMD (ladder A7)

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 15.6 |  | 13.1 |  | 4.8 | 4.1 | 0.93 |  | 0.74 |  | 24.4 |  | 15.2 |  | 48.1 |  | 0.63 |  | 76 |
| No reuse | 29.2 | +13.6 | 33.2 | +20.1 | 5.2 | 11.2 | 0.83 | -0.10 | 0.76 | +0.02 | 42.5 | +18.0 | 16.8 | +1.6 | 83.2 | +35.1 | 0.63 | -0.01 | 68 |

#### AMD (ladder A7): still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 17.4 | 16.6 | 11.2 | 5.1 | 10.6 | 17.6 | 13.1 |  |  |  |
| No reuse | 40.8 | 28.9 | 28.7 | 19.3 | 42.6 | 38.7 | 33.2 | +20.1 | 0 | 6 |

#### AMD (ladder A7): moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 23.7 | 32.8 | 18.3 | 21.9 | 17.1 | 32.6 | 24.4 |  |  |  |
| No reuse | 49.0 | 39.6 | 32.4 | 37.7 | 45.1 | 51.0 | 42.5 | +18.0 | 0 | 6 |

#### pmndrs A-SVGF

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 9.0 |  | 8.0 |  | 3.5 | 3.7 | 0.99 |  | 0.90 |  | 11.5 |  | 9.8 |  | 19.5 |  | 0.86 |  | 0 |
| No reuse | 7.7 | -1.2 | 6.4 | -1.6 | 3.1 | 3.2 | 0.99 | +0.00 | 0.92 | +0.02 | 11.2 | -0.3 | 9.2 | -0.6 | 20.0 | +0.5 | 0.87 | +0.01 | 1 |

#### pmndrs A-SVGF: still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 10.1 | 12.8 | 6.5 | 3.7 | 5.1 | 9.8 | 8.0 |  |  |  |
| No reuse | 7.4 | 9.7 | 5.5 | 2.9 | 3.6 | 9.2 | 6.4 | -1.6 | 6 | 0 |

#### pmndrs A-SVGF: moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 11.9 | 17.1 | 8.7 | 11.3 | 4.7 | 15.1 | 11.5 |  |  |  |
| No reuse | 9.8 | 16.4 | 8.9 | 12.3 | 3.6 | 16.0 | 11.2 | -0.3 | 3 | 3 |

#### A-SVGF, noise floor 4

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 8.8 |  | 7.4 |  | 3.4 | 3.2 | 0.99 |  | 0.90 |  | 11.7 |  | 9.5 |  | 20.0 |  | 0.86 |  | 0 |
| No reuse | 7.7 | -1.1 | 6.0 | -1.4 | 2.8 | 3.0 | 0.99 | +0.01 | 0.92 | +0.02 | 12.1 | +0.4 | 9.2 | -0.3 | 21.6 | +1.6 | 0.86 | +0.00 | 1 |

#### A-SVGF, noise floor 4: still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 9.6 | 12.4 | 5.9 | 3.3 | 4.4 | 8.9 | 7.4 |  |  |  |
| No reuse | 7.1 | 9.4 | 4.9 | 2.8 | 3.2 | 8.5 | 6.0 | -1.4 | 6 | 0 |

#### A-SVGF, noise floor 4: moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 11.9 | 17.4 | 8.9 | 11.9 | 4.2 | 15.8 | 11.7 |  |  |  |
| No reuse | 10.6 | 17.5 | 9.8 | 13.7 | 3.3 | 17.8 | 12.1 | +0.4 | 2 | 3 |

#### A-SVGF, 3 a-trous passes, noise floor 4

| Candidate | cold rmse | Δ | still rmse | Δ | still fine | still blotch | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving sharpness | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 9.6 |  | 7.6 |  | 3.4 | 3.5 | 0.99 |  | 0.90 |  | 12.0 |  | 10.1 |  | 20.2 |  | 0.86 |  | 0 |
| No reuse | 8.6 | -1.0 | 5.8 | -1.8 | 2.9 | 2.9 | 0.99 | +0.01 | 0.92 | +0.02 | 12.2 | +0.2 | 9.7 | -0.4 | 21.6 | +1.4 | 0.86 | +0.00 | 1 |

#### A-SVGF, 3 a-trous passes, noise floor 4: still rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 9.7 | 12.2 | 6.2 | 3.6 | 5.0 | 9.0 | 7.6 |  |  |  |
| No reuse | 6.8 | 8.8 | 4.6 | 3.0 | 3.7 | 8.2 | 5.8 | -1.8 | 6 | 0 |

#### A-SVGF, 3 a-trous passes, noise floor 4: moving rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ray reuse | 12.2 | 17.4 | 9.1 | 12.2 | 4.8 | 16.2 | 12.0 |  |  |  |
| No reuse | 10.6 | 17.2 | 9.7 | 13.9 | 3.9 | 17.9 | 12.2 | +0.2 | 3 | 3 |

