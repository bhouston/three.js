# GSA scalar development baseline

Run `python research/baked-hsn/gsa_baseline.py /path/to/houston-stratified-noise /path/to/three-gsa`. This research measurement reads the precomputed scalar atlas from [bhouston/three-gsa](https://github.com/bhouston/three-gsa) commit `37cfff66b5ed62111ee1518ca8871534a5fa696b`; it does not run its optimizer. The checkout's `packages/example/public/noise/source-manifest.json` records the evaluated seed-1, 3,000-step profile, PNG SHA-256 `cf538357aff97550a45f74f7c30b8a10a8fc4c2cd78d723cf18f4f39bee74ad5`, and decoded data SHA-256 `f335d55f6e719d55313080225f7627a4aa684aded481608da2bb72b3e3fc627c`. The script checks both hashes and the 128×4096 grayscale layout. It reads the external atlas without committing a copy.

Three GSA identifies its new code as MIT, with FAST-derived portions under Electronic Arts' BSD-3-Clause; see its [third-party notices](https://github.com/bhouston/three-gsa/blob/37cfff66b5ed62111ee1518ca8871534a5fa696b/packages/three-gsa/THIRD_PARTY_NOTICES.md), package licenses and source manifest. This result is not a new timing measurement and does not assert performance of a newly generated mask on this GPU.

The script decodes at 8-bit bin centers and implements the source's 32-slice playback with per-cycle (37,71) shift. It verifies every pixel has one value in each 1/32 temporal stratum, and checks boundary addresses against the package's runtime tests. The 10 original one-value integrands and prefix/reset protocols match `one-value-quantized.json`; truth is the continuous-domain integral. The N=256 prefix pooled RMSE is 0.00315582.

| Frames after reset | Mean pooled RMSE (range over four windows) |
| ---: | ---: |
| 1 | 0.042572 (0.042488–0.042652) |
| 2 | 0.027760 (0.027725–0.027776) |
| 4 | 0.017446 (0.017417–0.017467) |
| 8 | 0.010992 (0.010906–0.011059) |

An independent rerun reproduced all JSON values exactly. These are correlated windows of one fixed seed-1 atlas, not independent trials or a confidence interval. This published atlas is scalar; there is no justified independent second component here, so no two-value baseline is claimed. No held-out root seeds or scenes were used. These flat-field numbers do not establish scene performance, statistical parity, Phase 1 completion or any result from the Phase 2 budget study.
