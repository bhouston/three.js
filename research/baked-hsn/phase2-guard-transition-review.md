# Prepared Phase 2 guard transition — review only

This commit is prepared on an isolated local branch. Applying it makes the proposed study path executable; **do not apply it until the final protocol, exact sources, physical preflights, manifest and execution plan are reviewed and approved**. Preparing this commit is not a protocol freeze or authorization to run. No driver, browser or GPU was launched to prepare it.

The exact changes set five booleans from `false` to `true`:

1. `phase2-study-orchestrator.mjs`: `EXECUTION_ENABLED` (study CLI).
2. `fast-single-budget-transport.mjs`: `SINGLE_BUDGET_APPROVED` (FAST driver).
3. `fast-single-budget-instrument.mjs`: generated FAST page's `approved` (FAST browser path).
4. `gsa-single-budget-bridge.mjs`: `EXECUTION_ENABLED` (GSA driver).
5. `gsa-single-budget-bridge.html`: `EXECUTION_ENABLED` (GSA browser path).

The older `fast-budget-run-contract.mjs` `PHASE2_APPROVED` remains **false**; this transition concerns only the reviewed single-budget path. The dependent FAST instrumented-source hash in `fast-single-budget-transport.mjs` and GSA HTML hash in `budget-transport-pilot-page.mjs` are refreshed. The synthetic pilot's exact replacement points and guard-state tests are updated for the new values; its fixed-work restrictions and synthetic clock remain. These changes alter the source and derived-page hashes, so earlier physical preflight records are not provenance evidence for the new bytes. Review the guard-only semantic diff and decide/document any required repeat correctness preflight before study execution. Do not relabel old evidence as measured on these hashes.

Safe review/application order:

1. Complete and commit the final protocol and remaining scientific/hardware decisions first, keeping guards closed. Review the code, timeout/cleanup, error handling, analysis and physical preflight requirements.
2. Review this isolated commit's exact diff and resolve any intervening source changes; cherry-pick only after the explicit freeze and permission. Re-run focused CPU tests without launching drivers. Check that no unrelated legacy guard changed.
3. On the final exact source and configured environment, regenerate a **new** `phase2-reviewed-manifest.mjs create CONFIG_JSON NEW_MANIFEST_JSON` candidate, then run its `verify` command. Review source/compiler, derived-page, driver, orchestrator, schedule, executable and environment hashes and actual config; retain the new manifest. The old candidate is invalid because guard/source hashes changed. Record the final reviewed manifest hash in a separate review record that is not itself a manifest input; any subsequent manifest-input change requires regeneration and re-review.
4. Complete or repeat any exact-source correctness-only physical preflight required by the frozen plan, ensuring exclusive GPU use and no quality measurements. Record the resulting evidence and confirm whether it affects the frozen input inventory; if a manifest input changes, return to step 3. Only then may a separately supervised execution proceed under the approved protocol and swarm inbox/progress contract.

The CPU tests here verify the new constant values, source pin consistency, synthetic instrumentation and controller mocks; they do not start the enabled study or validate GPU behavior. Documentation describing the prior closed guards is historical and must be updated in the actual approval change as appropriate. Retain nulls, failures and unattempted runs; do not claim FAST parity or a sub-100 ms bake from this transition.
