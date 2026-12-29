# VerifyScript study

The [comparison with dev](https://github.com/bhouston/three.js/pull/447) shows the contracts and changes to Three.js. The [full report](threejs-formal-verification.md) explains the results, assumptions and limits.

Use Node.js 24. From the root of this study branch run

```sh
cd verification
npm ci
npm test
npm run check
```

The tests exercise the annotated classes, property suggesters and reporting. The check reads the adjacent `src` tree, checks contracts in batches and runs regression cases. It compares the source digest and declaration IDs against [the reviewed baseline](scripts/three-baseline.txt). Open `coverage/three/index.html` for the report. The study workflow uploads the same directory.

To check one class from this directory, run

```sh
npm run vsc -- check --isolated --float64 ../src/math/Line3.js
```

The study uses published VerifyScript packages pinned by its own lockfile. It requires no VerifyScript checkout or root Three.js install.
