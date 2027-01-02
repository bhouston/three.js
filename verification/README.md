# VerifyScript study

Use Node.js 26. From the repository root, run

```sh
npm ci
npm run verify
```

The command checks annotated files in batches against the [903 tracked declarations](scripts/three-baseline.txt). Missing proofs fail the check. Open `verification/coverage/three/index.html` for the report.

Run `npm run test:verification` for the study’s regression tests. For the assumptions and examples, see the [full report](threejs-formal-verification.md).
