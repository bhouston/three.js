# Current dev baseline: complete denoisers

Production SSR, 960 x 540, matched 256-ray reference, one seed per scene. Hardware: NVIDIA RTX 3060 Ti. Errors are display-space RMSE times 1000; Δ is relative to three.js dev. Scene comparisons use a 2% threshold, not a measured seed spread for this run.

### Mean of six scenes, Δ to three.js dev

| Candidate | cold rmse | Δ | still rmse | Δ | still brightness | Δ | still sharpness | Δ | moving rmse | Δ | moving flicker | Δ | moving trail | Δ | moving fireflies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.5 |  | 18.5 |  | 0.88 |  | 0.61 |  | 26.9 |  | 13.5 |  | 51.5 |  | 2 |
| Input | 57.7 | +36.1 | 57.7 | +39.2 | 1.00 | +0.12 | 0.97 | +0.36 | 55.6 | +28.7 | 76.6 | +63.0 | 77.9 | +26.4 | 851 |
| three.js (PR #374) | 13.5 | -8.0 | 9.9 | -8.6 | 0.99 | +0.11 | 0.61 | -0.00 | 27.7 | +0.8 | 15.7 | +2.1 | 73.0 | +21.6 | 337 |
| AMD (ladder A7) | 14.0 | -7.5 | 11.0 | -7.4 | 0.94 | +0.06 | 0.79 | +0.18 | 23.1 | -3.8 | 13.8 | +0.3 | 46.3 | -5.1 | 53 |
| AMD published | 20.2 | -1.3 | 13.8 | -4.7 | 0.91 | +0.03 | 0.81 | +0.20 | 30.9 | +4.0 | 18.7 | +5.2 | 66.1 | +14.6 | 219 |
| pmndrs FFX | 13.7 | -7.8 | 11.0 | -7.4 | 0.94 | +0.07 | 0.86 | +0.25 | 24.9 | -2.0 | 15.2 | +1.7 | 49.1 | -2.4 | 78 |
| pmndrs SVGF | 6.8 | -14.8 | 5.3 | -13.1 | 0.99 | +0.12 | 0.96 | +0.35 | 21.3 | -5.6 | 11.7 | -1.9 | 51.1 | -0.3 | 178 |
| pmndrs A-SVGF | 6.9 | -14.6 | 5.8 | -12.7 | 0.99 | +0.12 | 0.95 | +0.34 | 9.5 | -17.4 | 8.0 | -5.6 | 16.3 | -35.2 | 0 |
| pmndrs recurrent | 9.6 | -11.9 | 8.9 | -9.6 | 0.99 | +0.11 | 0.86 | +0.25 | 13.6 | -13.3 | 12.6 | -0.9 | 27.1 | -24.4 | 0 |

### cold.rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.2 | 20.8 | 19.3 | 16.9 | 23.8 | 27.0 | 21.5 |  |  |  |
| Input | 63.9 | 51.9 | 58.0 | 47.2 | 61.6 | 63.5 | 57.7 | +36.1 | 0 | 6 |
| three.js (PR #374) | 15.9 | 13.2 | 13.4 | 8.6 | 13.0 | 17.1 | 13.5 | -8.0 | 6 | 0 |
| AMD (ladder A7) | 15.2 | 17.5 | 12.9 | 8.7 | 11.8 | 17.9 | 14.0 | -7.5 | 6 | 0 |
| AMD published | 22.9 | 20.6 | 20.1 | 14.1 | 20.7 | 22.7 | 20.2 | -1.3 | 3 | 2 |
| pmndrs FFX | 15.3 | 18.6 | 12.8 | 8.7 | 12.0 | 14.9 | 13.7 | -7.8 | 6 | 0 |
| pmndrs SVGF | 7.8 | 8.0 | 6.3 | 4.1 | 5.0 | 9.3 | 6.8 | -14.8 | 6 | 0 |
| pmndrs A-SVGF | 8.0 | 8.0 | 6.5 | 4.2 | 5.3 | 9.7 | 6.9 | -14.6 | 6 | 0 |
| pmndrs recurrent | 11.7 | 10.2 | 8.4 | 6.2 | 8.6 | 12.3 | 9.6 | -11.9 | 6 | 0 |

### still.rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 21.2 | 20.1 | 16.7 | 12.0 | 17.1 | 23.6 | 18.5 |  |  |  |
| Input | 63.9 | 52.0 | 58.1 | 47.1 | 61.6 | 63.3 | 57.7 | +39.2 | 0 | 6 |
| three.js (PR #374) | 11.7 | 15.4 | 7.8 | 6.5 | 7.5 | 10.1 | 9.9 | -8.6 | 6 | 0 |
| AMD (ladder A7) | 13.7 | 11.7 | 10.2 | 4.3 | 9.4 | 16.9 | 11.0 | -7.4 | 6 | 0 |
| AMD published | 17.1 | 13.3 | 13.9 | 6.4 | 13.5 | 18.6 | 13.8 | -4.7 | 6 | 0 |
| pmndrs FFX | 14.7 | 12.0 | 11.1 | 5.9 | 11.0 | 11.5 | 11.0 | -7.4 | 6 | 0 |
| pmndrs SVGF | 6.5 | 6.5 | 4.8 | 3.0 | 3.6 | 7.7 | 5.3 | -13.1 | 6 | 0 |
| pmndrs A-SVGF | 6.8 | 7.0 | 5.3 | 2.9 | 4.2 | 8.5 | 5.8 | -12.7 | 6 | 0 |
| pmndrs recurrent | 11.0 | 9.8 | 7.7 | 5.6 | 7.8 | 11.6 | 8.9 | -9.6 | 6 | 0 |

### moving.rmse per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 24.7 | 26.0 | 27.8 | 27.0 | 21.0 | 34.7 | 26.9 |  |  |  |
| Input | 67.7 | 47.0 | 55.3 | 49.6 | 55.8 | 58.3 | 55.6 | +28.7 | 0 | 6 |
| three.js (PR #374) | 15.2 | 23.0 | 27.4 | 19.0 | 55.6 | 25.9 | 27.7 | +0.8 | 4 | 1 |
| AMD (ladder A7) | 20.6 | 30.2 | 17.7 | 21.7 | 16.6 | 32.0 | 23.1 | -3.8 | 5 | 1 |
| AMD published | 24.5 | 30.7 | 25.5 | 38.5 | 28.2 | 37.9 | 30.9 | +4.0 | 1 | 4 |
| pmndrs FFX | 21.9 | 34.0 | 19.1 | 22.4 | 19.4 | 32.4 | 24.9 | -2.0 | 5 | 1 |
| pmndrs SVGF | 9.4 | 15.6 | 19.4 | 26.6 | 30.7 | 25.9 | 21.3 | -5.6 | 4 | 1 |
| pmndrs A-SVGF | 8.7 | 11.4 | 7.8 | 10.9 | 3.9 | 14.0 | 9.5 | -17.4 | 6 | 0 |
| pmndrs recurrent | 14.9 | 16.5 | 13.2 | 9.3 | 9.6 | 17.9 | 13.6 | -13.3 | 6 | 0 |

### still.sharpness per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 0.41 | 0.68 | 0.62 | 0.64 | 0.70 | 0.62 | 0.61 |  |  |  |
| Input | 0.95 | 0.98 | 0.97 | 1.00 | 1.00 | 0.94 | 0.97 | +0.36 | 6 | 0 |
| three.js (PR #374) | 0.52 | 0.63 | 0.59 | 0.67 | 0.62 | 0.61 | 0.61 | -0.00 | 2 | 3 |
| AMD (ladder A7) | 0.65 | 0.78 | 0.82 | 0.92 | 0.88 | 0.70 | 0.79 | +0.18 | 6 | 0 |
| AMD published | 0.68 | 0.80 | 0.83 | 0.93 | 0.91 | 0.72 | 0.81 | +0.20 | 6 | 0 |
| pmndrs FFX | 0.75 | 0.86 | 0.87 | 0.95 | 0.95 | 0.79 | 0.86 | +0.25 | 6 | 0 |
| pmndrs SVGF | 0.92 | 0.96 | 0.96 | 1.03 | 1.00 | 0.86 | 0.96 | +0.35 | 6 | 0 |
| pmndrs A-SVGF | 0.92 | 0.96 | 0.96 | 1.03 | 1.00 | 0.85 | 0.95 | +0.34 | 6 | 0 |
| pmndrs recurrent | 0.69 | 0.87 | 0.87 | 0.97 | 0.97 | 0.80 | 0.86 | +0.25 | 6 | 0 |

### moving.trail per scene

| Candidate | Floor | Staircase | Motion | Edges | Light switch | Curved gloss | Mean | Δ | Scenes better | Scenes worse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| three.js dev | 45.6 | 40.4 | 74.6 | 38.6 | 56.3 | 53.2 | 51.5 |  |  |  |
| Input | 93.6 | 59.6 | 77.2 | 67.3 | 92.0 | 77.7 | 77.9 | +26.4 | 0 | 6 |
| three.js (PR #374) | 30.7 | 35.5 | 82.6 | 26.5 | 224.0 | 38.9 | 73.0 | +21.6 | 4 | 2 |
| AMD (ladder A7) | 42.1 | 46.9 | 44.4 | 35.0 | 59.9 | 49.7 | 46.3 | -5.1 | 4 | 2 |
| AMD published | 46.6 | 48.6 | 68.6 | 64.5 | 107.3 | 60.8 | 66.1 | +14.6 | 1 | 5 |
| pmndrs FFX | 43.6 | 51.0 | 47.3 | 35.3 | 68.4 | 49.1 | 49.1 | -2.4 | 4 | 2 |
| pmndrs SVGF | 18.9 | 24.1 | 59.6 | 36.3 | 129.8 | 38.0 | 51.1 | -0.3 | 5 | 1 |
| pmndrs A-SVGF | 17.0 | 17.2 | 19.4 | 16.2 | 6.7 | 21.2 | 16.3 | -35.2 | 6 | 0 |
| pmndrs recurrent | 34.5 | 25.4 | 33.8 | 14.2 | 27.4 | 27.1 | 27.1 | -24.4 | 6 | 0 |

