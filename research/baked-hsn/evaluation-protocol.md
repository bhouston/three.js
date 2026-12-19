# Evaluation protocol: development and held-out split

**Preliminary registration, before held-out evaluation.** This fixes the statistical interpretation and dataset boundary; the candidate, loss, implementation, and exact final metric list must still be frozen and versioned before Phase 5. No bHSN result is claimed here.

## Data boundary

Development uses flat-field integrands, HSN seeds 1–4 and the SSR scene. Held out until the configuration is frozen: seeds 5–8, VXGI, the new GGX scene and the motion scene. Store the frozen commit, build inputs, optimizer parameters, seed mapping, scene versions and metric implementation hash before running those inputs. The existing FAST atlas is one deterministic artifact: different frame windows or spatial offsets from it do not become independently generated atlases. Its results describe that fixed atlas unless independent FAST realizations are actually generated and evaluated.

The numbered split refers to the **root seed** passed to the multivalue sampler, not its derived per-dimension hash seed: dimension `d` uses `4 * root + d + 1`. Thus development root seeds 1–4 generate dimension seeds 5–18 for the first two dimensions; those integers are not held-out root-seed evaluations. Some historical-reproduction probes instead call the scalar primitive directly with explicit dimension seeds 1–4, including historical root seed 0. Those checks are supplementary development probes, not four additional root-seed realizations. Historical root 0 and directly supplied dimension seeds must remain identified as such; they must not be pooled as independent root-seed trials. The earlier protocol did not spell out these namespaces, so this clarification records the actual implementation before any held-out root-seed evaluation and avoids treating the same numeric label in two namespaces as the same experiment.

## Units and error

For quality, the experimental unit is an independently generated seed or scene, as appropriate to the question. Aggregate pixels, integrands and repeated timing captures within a unit according to a frozen definition before estimating uncertainty; frames and pixels are not independent replications. Paired comparisons use matched scene, seed or other defensible paired unit, filter, integrand, reference and quantization. Do not label repeated runs of deterministic code as independent quality samples. Report all per-unit values and exclusions. Timing repeats measure execution variability and are reported separately from quality seed variance.

For a metric where lower is better and FAST is positive, define the paired relative difference `(candidate - FAST) / FAST` for each independent paired unit, then report its mean and a paired 95% confidence interval, stating the method and assumptions. Zero or near-zero FAST values require a prespecified absolute scale or a different metric; do not divide by an unstable denominator. If independent FAST realizations cannot be obtained, report the comparison conditional on the fixed atlas and do not generalize its atlas variance. With too few independent units or unsupported assumptions, report the result as inconclusive rather than treating a narrow repeated-frame interval as evidence.

## Decision rules

For each preregistered equivalence metric, use a relative margin of ±2% unless a different margin was specified and frozen before held-out evaluation. Call equivalence only when the entire paired 95% interval lies within that margin. An interval containing zero, a nonsignificant test, or a point estimate within 2% alone does not establish equivalence. A candidate is demonstrably better when the entire interval lies below the lower equivalence margin; an interval entirely above the upper margin indicates a meaningful regression. All other cases are inconclusive. A one-sided “no worse than 2%” claim, if used, must be labeled as non-inferiority and prespecified separately; it is not a two-sided equivalence claim.

The development-stage targets of at most +5% for the single-value threshold metric and +10% for the two-value threshold metric are screening thresholds, not substitutes for the held-out equivalence rule. Require every designated Tier A metric, scene and history length to satisfy its declared criterion before claiming overall parity. Report all metrics, including regressions and inconclusive intervals; do not select only successful seeds or frames.

## Timing

Record physical adapter identity, browser, driver where available, device and compiler setup, warmup, timestamp feature availability, queue completion and actual checkpoint time. GPU timestamps cover only their declared GPU interval; cold end-to-end wall time includes the stated setup, compilation, allocation, submission and completion, and should separately report mapping/readback when required. Report distributions and setup-cache conditions. A benchmark must run each variant sequentially for several seconds, without vsync or frame caps, count completed frames, and drain queued work before switching. A synthetic timing probe is not a bake result.

## Freeze record required before held-out work

Record the chosen method and all options, mask size and format, dimension seed and step mapping, optimizer initialization and stopping rule, exact losses and filter support, sampling and texture quantization, playback and reset semantics, baseline versions, full metrics and aggregation, reference construction, allowed hardware, missing-data policy, equivalence margins and analysis scripts. Date and commit that record. If a deviation is necessary, document it and distinguish exploratory analysis from the frozen evaluation.
