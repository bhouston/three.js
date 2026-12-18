# Historical X5 phase-versus-hash reproduction

`python research/baked-hsn/temporal_x5_reproduction.py HSN_CHECKOUT` reproduces the original X5 comparison of HSN's stratified spatial phase against a per-pixel PCG hash phase, using the same temporal steps in both cases. It validates hashes of the original X5, sampler, integrand, common analysis and archive sources. The computation uses the original phase constructors, spatial filters and RMS aggregation; to avoid duplicate work it computes each EMA once for both filters, with the same operations as the original `ema_blur` function.

The original inputs are 144² pixels, frames 0–255, an α=.1 EMA initialized from the first frame, measurements at frames 128–255 after cropping eight pixels, and box3 or Gaussian σ=1 truncate 3. It pools all ten one-value or 14 two-value integrands in quadrature. HSN `with_steps` directly uses effective dimension seeds 1 and 2; the hash phase uses the original unseeded `d+7001` hash. These are not held-out HSN root-seed evaluations. The labels of the original temporal step cases, including one named for VXGI, identify constants only; no VXGI scene is accessed.

The seven one-value step cases and three two-value step pairs each have two phases and two filters: all 40 archived X5 values match exactly on this machine. Selected pooled RMSEs follow (the first value is box3 and the second Gaussian σ=1):

| Case | HSN phase | Hash phase |
| --- | --- | --- |
| 1D golden | 0.008871 / 0.006888 | 0.011810 / 0.010014 |
| 2D R2 steps | 0.016914 / 0.014246 | 0.016793 / 0.014230 |
| 2D R4 steps 0,1 | 0.017049 / 0.014214 | 0.018527 / 0.015697 |

The result depends on the chosen step and filter: the selected 2D R2 case does not demonstrate a benefit for HSN. These are historical, fixed-phase, 24-bit observations from one configuration, not independent seed replications, matched texture comparisons, scene evidence or a parity claim. This reproduction does not run an optimizer, Phase 2 or held-out inputs. The JSON contains no timing values; `python -m unittest discover -s research/baked-hsn -p test_temporal_x5_reproduction.py` checks recorded case and phase coverage. The main command verifies all 40 values against the pinned archive when run.
