# Historical two-value convergence reproduction

This development-only check reproduces the two-value HSN, PCG white and FAST per-pixel convergence data in archived temporal analysis section AB. Run:

```sh
python research/baked-hsn/two_value_convergence_reproduction.py /path/to/houston-stratified-noise
```

The script hash-checks the original sampler, integrands, FAST atlas and archived raw data. It generates 1,024 frames for 64×64 pixels, evaluates all 14 historical two-value integrands, computes each pixel's prefix average and its RMSE against the known integral, and takes the root-mean-square across integrands in each group. It reproduces all 11 powers-of-two from 1 to 1,024, each group's fitted slope over 8–1,024 frames, and the per-integrand RMSE at 64 and 256 frames. Across the three methods, all checked values match the historical raw data with maximum relative difference 5.0×10⁻¹⁶. The suite includes synthetic AO- and GGX-like flat-field integrands; it does not inspect the held-out GGX scene.

At 256 frames, the historical all-integrand grouped RMSE is 0.00517882 for HSN effective dimension seeds (1, 2), and 0.00996297 for the one fixed FAST atlas. Replacing the HSN dimension seeds with the other development pair (3, 4) gives 0.00514962; the mean across these two paired configurations is 0.00516422, with range 0.00514962–0.00517882. Those two configurations use the same grid and step constants, and do not provide a 95% interval or a scene-level comparison.

Historical HSN root seed 0 maps to effective dimension seeds (1, 2). The additional pair uses (3, 4) explicitly; these are supplementary scalar-seed probes, not additional numbered root-seed trials. The numbered development/held-out split applies to root seeds, as clarified in [the evaluation protocol](evaluation-protocol.md). PCG uses historical salt 0; FAST uses one deterministic atlas and cyclic texture playback. Procedural outputs retain 24 bits while FAST texture values use 8-bit bin centers. This preserves the published measurement and is not an identically quantized evaluation. It is an unfiltered, prefix-from-frame-zero test; it does not establish short-history EMA quality, engine parity, or a Phase 1 gate pass.
