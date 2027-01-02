# VerifyScript study

From the repository root, run

```sh
npm ci
npm run verify
```

The root `verify.config.js` selects JavaScript sources under `src`. VerifyScript checks annotated functions and methods in isolation using 64-bit floating-point arithmetic. A failed contract or an unsupported check produces a diagnostic and a nonzero exit status.
