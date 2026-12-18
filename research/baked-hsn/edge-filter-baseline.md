# Development probe: fixed-guide edge-aware filtering

Run `python research/baked-hsn/edge_filter_baseline.py HSN_CHECKOUT > edge-filter-baseline.json`. It checks the pinned temporal sampler and FAST atlas hashes. A 128² periodic field has a vertical step in the underlying probability: 0.25 on the left, 0.75 on the right. A second exploratory setting uses 0.3 and 0.7. At each pixel the stochastic sample is the indicator `u < probability`; its continuous-domain expectation is the probability. Values are quantized to 8-bit bin centers, so the first setting has exact discrete expectations, while the second retains a small quantization bias. The clean binary guide marks the edge. This synthetic, noiseless guide is an optimistic test and does not model an estimated depth, normal or motion guide.

The three-iteration à-trous filter uses the separable B3 spline kernel [1, 4, 6, 4, 1] / 16 at strides 1, 2 and 4, fixed-guide Gaussian weights with sigma 0.1, and periodic boundaries. It is compared to an unfiltered image and periodic sigma-1 Gaussian blur. Histories are normalized EMA with alpha 0.1 and no prior history, at ages 1, 2, 4 and 8. HSN root seeds 1–4 are crossed with starts 0, 8, 16 and 24; FAST uses one fixed spatiotemporal atlas and those four starts. The edge statistic covers four columns on each side of both boundaries, including the periodic one. Reported values average per-run RMSE, not pooled MSE; windows and fixed-atlas slices are correlated. Raw rows, including unfiltered and interior results, are in the JSON.

| Thresholds (left/right) | Age | Filter | HSN total / edge RMSE | FAST total / edge RMSE |
| --- | ---: | --- | ---: | ---: |
| .25/.75 | 1 | Gaussian | .069751 / .099398 | .059223 / .095591 |
| .25/.75 | 1 | à-trous | .003555 / .005224 | .006154 / .009780 |
| .25/.75 | 4 | Gaussian | .032593 / .078672 | .034399 / .079971 |
| .25/.75 | 4 | à-trous | .000970 / .001473 | .002673 / .003687 |
| .25/.75 | 8 | à-trous | .000487 / .000710 | .001868 / .002485 |
| .3/.7 | 1 | Gaussian | .080471 / .098172 | .057823 / .084356 |
| .3/.7 | 1 | à-trous | .006287 / .008384 | .006266 / .009709 |
| .3/.7 | 4 | Gaussian | .037638 / .068790 | .030449 / .065829 |
| .3/.7 | 4 | à-trous | .002916 / .003879 | .002816 / .003705 |
| .3/.7 | 8 | à-trous | .001942 / .002541 | .002092 / .002860 |

The optimistic guide prevents cross-edge averaging; the filters have very different effective widths, so this is not a controlled filter-quality comparison. The 0.25/0.75 result favors HSN by more than 2× at ages 4 and 8. Its strength is sensitive to the threshold choice: the additional .3/.7 probe reduces that difference substantially, and the four HSN development seeds do not establish generality. Neither second probe was a preregistered held-out integrand, and no held-out scene or seed was examined. Treat the large ratio as an unverified, integrand-sensitive observation, not a quality or parity claim. A future preregistered integrand check and scene denoiser evaluation remain required.

`python -m unittest discover -s research/baked-hsn -p test_edge_filter_baseline.py` checks constant preservation and verifies that the guide suppresses edge leakage versus an uninformative guide. It does not validate a renderer or production denoiser.

For the à-trous total RMSE, the observed HSN ranges at ages 1, 4 and 8 are [.003290, .003819], [.000901, .001066], [.000449, .000514] for .25/.75 and [.005752, .006865], [.002639, .003089], [.001768, .002108] for .3/.7. The corresponding FAST ranges are [.006048, .006283], [.002488, .002886], [.001735, .001941] and [.005980, .006568], [.002613, .002945], [.001991, .002162]. These are descriptive ranges, not confidence intervals.
