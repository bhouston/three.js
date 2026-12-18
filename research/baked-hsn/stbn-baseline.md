# STBN development baseline

Run `python research/baked-hsn/stbn_baseline.py /path/to/houston-stratified-noise /path/to/STBN.zip`. This research-only evaluation reads the original external NVIDIA archive in memory; it does not copy or commit the restricted texture assets. The archive is [`Assets/STBN.zip` at NVIDIA-RTX/STBN commit `48b2839e4d8b7f0202ac72c6b0ae720d235a5b8b`](https://github.com/NVIDIA-RTX/STBN/tree/48b2839e4d8b7f0202ac72c6b0ae720d235a5b8b/Assets), SHA-256 `f262aaa79704b913ad1ac22b11674931c5c16a788688f8ce49ec43d59eb5c747`. The HSN checkout's `textures/stbn/SOURCE.md` records the source, authors and license terms: NVIDIA's non-commercial license permits research and evaluation, with conditions on distribution; the assets are not included in the MIT repository. Consult the original [NVIDIA license](https://github.com/NVIDIA-RTX/STBN/blob/48b2839e4d8b7f0202ac72c6b0ae720d235a5b8b/License.txt) for reuse. The comparison numbers and code alone do not confer permission to redistribute assets or use them commercially.

The script hash-checks the archive, pinned MIT HSN sampler and integrands, and archived historical results. It validates all 64 scalar 128×128 `L` slices and all 64 vector 128×128 `RGBA` slices, decoding the first two vector channels as in the reference. Samples use native 8-bit bin centers. Playback uses the original 64-frame slice cycle and per-cycle spatial shift; it is a fixed atlas, not an independent-seed ensemble. The archive can be held in the task-local workspace but must not be committed with this code.

The flat-field integrands, 64² no-filter prefixes, 128² normalized EMA α=0.1 reset windows, 8-bit output, ages 1/2/4/8, periodic Gaussian σ=1 truncate 4, and starts 0/8/16/24 match the HSN and FAST development evaluations. The 256-frame pooled prefix RMSE is 0.00777073 for ten one-value integrands and 0.0159450 for 14 two-value integrands. As a provenance and playback check, all 24 historical per-integrand 256-frame results match the hash-checked HSN historical table exactly on the machine used; the script enforces a tolerance of 1e-12.

| Values | Frames after reset | Mean pooled RMSE (range over four windows) |
| ---: | ---: | ---: |
| 1 | 1 | 0.053160 (0.052744–0.053657) |
| 1 | 2 | 0.032431 (0.032149–0.032640) |
| 1 | 4 | 0.018638 (0.018479–0.018768) |
| 1 | 8 | 0.012258 (0.012238–0.012279) |
| 2 | 1 | 0.082833 (0.082521–0.083030) |
| 2 | 2 | 0.055705 (0.055455–0.055995) |
| 2 | 4 | 0.036547 (0.036421–0.036620) |
| 2 | 8 | 0.025425 (0.025334–0.025541) |

Ranges describe correlated windows of one atlas, not confidence intervals. The synthetic AO and GGX functions are flat-field integrands; held-out root seeds and scenes were not evaluated. These results do not establish scene performance, parity or Phase 1 completion.
