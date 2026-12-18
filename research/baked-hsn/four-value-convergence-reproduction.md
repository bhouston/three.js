# Historical four-value convergence reproduction

Run `python research/baked-hsn/four_value_convergence_reproduction.py HSN_CHECKOUT`. The script verifies the original HSN noise and integrand sources, FAST atlas and historical `AB.json` hashes, then reproduces the original four-value AB **HSN, PCG white and FAST rows**. Other sampler rows are not reproduced. HSN uses historical root 0; white uses PCG salt 0. These are historical development-only inputs, not held-out HSN roots 5–8. FAST is one fixed atlas.

The historical protocol uses 64² pixels and frames 0–1,023, with 19 four-value integrands and no spatial filter. For each integrand it computes per-pixel prefix mean error and its RMSE across pixels, then combines integrands by RMS for each historical group. The script verifies every group curve at all 11 power-of-two prefix lengths, every group slope fitted over 8–1,024, and each integrand's RMSE at N=64 and N=256 against the pinned `AB.json`. Maximum relative differences are 4.60×10⁻¹⁶, 4.46×10⁻¹⁶ and 4.33×10⁻¹⁶ for HSN, white and FAST respectively. The script uses the original native output precision: HSN and white use 24-bit values, while FAST uses 8-bit atlas bin centers. These rows are historical reproduction, not matched-precision comparison.

| Sampler | All-integrand pooled RMSE N=256 | N=1,024 | Log-log slope N=8–1,024 |
| --- | ---: | ---: | ---: |
| HSN | 0.011129 | 0.003208 | −0.696 |
| PCG white | 0.028440 | 0.014307 | −0.498 |
| FAST | 0.016990 | 0.008635 | −0.518 |

These describe one HSN root, one white salt and one fixed FAST atlas; pixels and frames are correlated and the table supplies neither a confidence interval nor a scene-level parity claim. It does not cover the remaining historical samplers, reset histories, a candidate baker, or Phase 2. `python -m unittest discover -s research/baked-hsn -p test_four_value_convergence_reproduction.py` checks recorded coverage, positivity, reference differences and selected pooled values. The script itself performs the original-reference comparisons on recomputation.
