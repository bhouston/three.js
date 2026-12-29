# Three.js verification with VerifyScript

VerifyScript checks an [annotated fork](https://github.com/bhouston/three.js/tree/proofscript-math) of Three.js, the branch `proofscript-math`. This report lists what that work found, ordered by what matters most to users of Three.js, and then describes the proofs and their limits.

## Summary

**The findings that matter most take small numbers.** Moving the start of a line to its midpoint puts it in the wrong place. A ray can return the wrong hit point although its distance is right. A Bézier track can play a wrong value near a key, and `Object3D.add` can disconnect a whole subtree. None of these calls throws an error.

Every finding in this summary happens in [upstream Three.js at 66e8c9b](https://github.com/mrdoob/three.js/tree/66e8c9b1d96946332886b8d14f13aff911b8efc1) of 26 December 2026. The column **Fork** says whether the annotated fork repairs it, and **Patch** links a pull request on the fork that repairs the upstream code. None of these fixes has been proposed upstream, and the maintainers may not consider each case a bug. A library can reasonably ask for a separate target.

| Priority | What a user does                                                                                              | What happens                                        | Fork                                    | Patch                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1        | [Moves an endpoint of a line, or reuses a vector of a ray](#line-and-ray-queries-that-write-into-their-input) | A wrong position, without an error                  | Fixed, except `Ray.distanceSqToSegment` | [#395](https://github.com/bhouston/three.js/pull/395), [#396](https://github.com/bhouston/three.js/pull/396) |
| 2        | [Plays a Bézier track with flat time handles](#animation-near-a-flat-time-handle)                             | A wrong value near a key, without any shared object | Open                                    | [#397](https://github.com/bhouston/three.js/pull/397)                                                        |
| 3        | [Moves a parent under its own descendant](#a-parent-moved-under-its-descendant)                               | A lost subtree and an endless traversal             | Open                                    | None                                                                                                         |
| 4        | [Reverses a segment or swaps the vertices of a triangle](#other-shared-inputs-and-outputs)                    | Vertices collapse onto each other                   | Fixed                                   | None                                                                                                         |

The other findings are grouped by what triggers them: [a shared input and output](#other-shared-inputs-and-outputs), [rounding and incomplete data](#rounding-and-incomplete-data), [a parameter that only looks optional](#parameters-that-only-look-optional) and [extreme numbers](#extreme-numbers). [Issue #871](https://github.com/bhouston/verifyscript/issues/871) tracks the fixes and corrections.

### How to read the ratings

The ratings combine the impact with how likely a typical caller is to trigger the problem. They are judgments from the inputs and the API. We have no usage data.

- **High**: a plausible workflow gives a clearly wrong result or breaks traversal, without an error.
- **Medium**: a natural but less common edit in place, or a specialized workflow, gives a wrong result.
- **Low**: it takes an unusual way of sharing objects or malformed data, or the numerical difference is negligible.

Writing a result into an input changes that input, which is intended. The question is whether the result is the one that the original inputs give. No method can store two different results in one vector.

We ran each case of the tables below with Node 26.3 on both revisions, except the internal helper `cubicBezierSlope` and most of the missing arguments, which we checked in the source. **Fixed** means that the fork gives the expected result. To run an example, save it as an `.mjs` file in the root of an upstream Three.js checkout and run it with `node`.

### Line and ray queries that write into their input

All coordinates are on the x axis. The line goes from 1 to 5. The ray starts at 2 and points along +x. With a new vector as the target, each call gives the expected result.

| Method                      | Trigger                                                                                                                    | Expected | Upstream | Rating | Fork  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- | -------- | ------ | ----- |
| `Line3.at`                  | Move the start halfway along the segment, a natural way to clip                                                            | 3        | 4        | High   | Fixed |
| `Line3.closestPointToPoint` | Move the start to the projection of 3                                                                                      | 3        | 4        | High   | Fixed |
| `Ray.closestPointToPoint`   | Project 5 and write into the origin, or into the direction                                                                 | 5        | 6, or 20 | High   | Fixed |
| `Ray.at`                    | Distance 3, written into the direction. Writing into the origin works.                                                     | 5        | 8        | Medium | Fixed |
| `Ray.distanceSqToSegment`   | Segment from (5, −1, 0) to (5, 1, 0), with the direction as the optional point on the ray. The returned distance is right. | 5        | 8        | Low    | Open  |

```js
import { Line3, Ray, Vector3 } from './src/Three.Core.js';

const line = new Line3(new Vector3(1, 0, 0), new Vector3(5, 0, 0));
console.log(line.at(0.5, line.start).x); // 4 instead of 3

const ray = new Ray(new Vector3(2, 0, 0), new Vector3(1, 0, 0));
console.log(ray.at(3, ray.direction).x); // 8 instead of 5
```

`Line3.at` stores the scaled difference in the start before it adds the start. `Ray.at` copies the origin over the direction before it uses the direction. The patches [#395](https://github.com/bhouston/three.js/pull/395) and [#396](https://github.com/bhouston/three.js/pull/396) compute the result before they write it and allocate nothing. [A destination overwrote a live input](#a-destination-overwrote-a-live-input) has the details.

### Animation near a flat time handle

**High. Open on the fork, repaired by [#397](https://github.com/bhouston/three.js/pull/397).** `BezierInterpolant.evaluate` can return a value far from the curve, although the key times increase. It takes explicit Bézier time handles and a sample near a flat tangent. This track plays at 60 updates per second:

```js
import { AnimationClip, AnimationMixer, InterpolateBezier, NumberKeyframeTrack, Object3D } from './src/Three.Core.js';

const key = 0.9999;
const track = new NumberKeyframeTrack('.position[x]', [key, key + 1], [0, 100], InterpolateBezier);
track.settings = {
  outTangents: new Float32Array([key, 100 / 3, 0, 0]),
  inTangents: new Float32Array([0, 0, key, 200 / 3]),
};
const object = new Object3D();
const mixer = new AnimationMixer(object);
mixer.clipAction(new AnimationClip('move', 2, [track])).play();
for (let i = 0; i < 60; i++) mixer.update(1 / 60);
const fraction = (mixer.time - track.times[0]) / (track.times[1] - track.times[0]);
console.log(object.position.x, 100 * Math.cbrt(fraction)); // about 6.4394 instead of 4.6418
```

Both time handles are at the first key, so the time is the cube of the curve parameter and the value is linear in it. The search for the parameter stops at a small slope or runs out of iterations. This is a synthetic track. We tested no imported file. [Flat time tangents](#flat-time-tangents-in-bézier-interpolation) has the direct calls.

### A parent moved under its descendant

**High. Open on the fork, without a patch.** A hierarchy editor or a script that moves objects can do this. Building a tree in the normal way does not.

```js
import { Object3D } from './src/Three.Core.js';

const [root, a, b] = [new Object3D(), new Object3D(), new Object3D()];
root.add(a);
a.add(b);
b.add(a);
console.log(root.children.length, a.parent === b, b.parent === a); // 0 true true
```

The root has lost the subtree, and a traversal from `a` visits both objects again and again until the stack overflows. A repair has to refuse the ancestor before it removes it from its parent or fires an event. Walking up from the new parent costs time proportional to the depth, which matters for every `add`. An object without children needs no walk. See [the bounded traversal](#an-ancestor-can-become-its-own-descendant-121).

### Other shared inputs and outputs

These cases also take small numbers. In the first table an argument shares a vector with the object that changes. In the second table the result is written into an input.

| Method that changes its object            | Trigger and result                                                                                                 | Rating | Fork                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------ | --------------------------------------------- |
| `Line3.set`                               | `line.set(line.end, line.start)` turns [1, 5] into [5, 5] instead of [5, 1].                                       | Medium | Fixed                                         |
| `Triangle.set`                            | Swapping two vertices to reverse the winding makes them equal.                                                     | Medium | Fixed                                         |
| `Triangle.copy`                           | The other triangle has the same vertices in another order. One is lost.                                            | Medium | Fixed                                         |
| `Line3.applyMatrix4`                      | Both endpoints are the same vector. A translation by 1 moves it by 2.                                              | Medium | Fixed                                         |
| `Box2` and `Box3.setFromCenterAndSize`    | The center is the lower bound. With center and size 1, the upper bound is 1 instead of 1.5.                        | Medium | Fixed                                         |
| `Line3.copy`, `Ray.set`, `Ray.copy`       | The new end or direction is the old start or origin, which is overwritten first.                                   | Low    | Fixed                                         |
| `Box2` and `Box3`: `set`, `copy`, `union` | The new upper bound is the old lower bound, which is overwritten first.                                            | Low    | Fixed                                         |
| `Box2` and `Box3.translate`               | The offset is the lower bound. [1, 3] becomes [2, 5] instead of [2, 4].                                            | Low    | Fixed                                         |
| `Box2` and `Box3.expandByVector`          | The vector is the lower bound. [1, 3] becomes [0, 3] instead of [0, 4].                                            | Low    | Fixed                                         |
| `Plane.setFromNormalAndCoplanarPoint`     | The point is the old normal. The constant is −1 instead of 0.                                                      | Low    | Fixed                                         |
| `SphericalHarmonics3.scale`               | One vector is stored as two coefficients. Scaling by 2 multiplies it by 4. The constructor makes separate vectors. | Low    | Open. Its contract requires separate vectors. |

| Method that writes a result                            | Trigger and result                                                                       | Rating | Fork  | Patch                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------ | ----- | ----------------------------------------------------- |
| `LineCurve` and `LineCurve3`: `getPoint`, `getPointAt` | Shorten a curve by writing into its first point. The middle of [1, 5] is 0 instead of 3. | Medium | Open  | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Triangle.getInterpolation`                            | Write into a vertex value. Its share of the result is lost.                              | Medium | Open  | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Triangle.getInterpolatedAttribute`                    | Write into the barycentric weights. The result is 0, also at a vertex.                   | Medium | Open  | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Box3.getBoundingSphere`                               | The center of the sphere is a corner of the box. The radius is 1 instead of 2.           | Medium | Open  | None                                                  |
| `Triangle.getMidpoint`                                 | Write into vertex c. The coordinates 1, 2, 0 give 2 instead of 1.                        | Medium | Fixed | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Triangle.getNormal`                                   | Write into vertex a or b. A valid triangle can give the normal 0.                        | Low    | Open  | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Capsule.getCenter`                                    | Write into the start. The center is the end.                                             | Low    | Open  | [#378](https://github.com/bhouston/three.js/pull/378) |
| `OBB.clampPoint`                                       | Write into `halfSize`. The limits are lost.                                              | Low    | Open  | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Box2` and `Box3.clampPoint`                           | Write into a bound. The point stays outside the box.                                     | Low    | Fixed | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Sphere.clampPoint`                                    | Write into the center. 2 becomes 0 instead of 1 for a unit sphere.                       | Low    | Fixed | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Plane.projectPoint`                                   | Write into the normal. Projecting 2 on the plane x = 0 gives −6.                         | Low    | Fixed | [#378](https://github.com/bhouston/three.js/pull/378) |
| `SphericalHarmonics3.getAt`, `getIrradianceAt`         | Write into one of the coefficients 1 to 8. Its term is wrong.                            | Low    | Fixed | [#378](https://github.com/bhouston/three.js/pull/378) |
| `Matrix3.transposeIntoArray`                           | Write into the elements of the matrix itself. `transpose` works in place.                | Low    | Fixed | None                                                  |

The evidence is in [the counterexamples](#counterexamples-when-inputs-are-shared), [the repairs](#repairs-for-those-counterexamples), [box construction](#box-construction-and-bézier-slopes), [the separate patches](#related-fixes-on-separate-threejs-branches) and [the bounding sphere](#a-shared-center-halves-the-bounding-sphere-radius).

### Rounding and incomplete data

Ordinary numbers trigger these cases, but the difference is tiny or the data is malformed. All are rated low.

| Method                           | Trigger and result                                                                 | Fork                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `MathUtils.smootherstep`         | At 0.999999 on [0, 1] the result is 1.0000000000000018, above 1.                   | Fixed                                                 |
| `CatmullRom`                     | At t = 1 the control point 0.1 becomes 0.09999999999999987.                        | Fixed                                                 |
| `QuadraticBezier`, `CubicBezier` | A first control point of −0 becomes +0 at t = 0.                                   | Fixed                                                 |
| `Box2` and `Box3.intersect`      | With shared bounds, −0 becomes +0. The box is the same.                            | Fixed                                                 |
| `Box3.setFromArray`              | The array [1, 2, 3, 4] has an incomplete vertex. The upper bound is (4, NaN, NaN). | Open. Three.js does not say what such an array means. |

See [spline endpoints](#spline-cancellation-and-signed-zero), [signed zero in box intersection](#branches-early-returns-and-fixed-loops) and [the box scan](#inference-on-a-strided-box-scan).

### Parameters that only look optional

The JSDoc of these methods marks a parameter as optional, but the code needs it. A caller who trusts the documentation gets `undefined` in a matrix or an error later. The code works for the calls in the library.

| Method                                                                                                                                   | What happens without the argument                                                             | Fork                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `Matrix3.set`, `Matrix4.set`                                                                                                             | `new Matrix3().set()` holds nine `undefined` values.                                          | Documentation corrected                                                 |
| `Frustum.set`, `Audio.setPlaybackRate`, `OBB.set`, and `generateArrayDeclaration`, `generateArray` and `generateStruct` of `NodeBuilder` | The missing value is used or stored.                                                          | Documentation corrected                                                 |
| `ComputeNode.getUpdateBeforeType`                                                                                                        | It reads `frame.compute` of a missing `frame`.                                                | Documentation corrected                                                 |
| `createTexture` and `updateTexture` of the WebGL fallback backend, `updateTexture` of the WebGPU backend                                 | The documented default `{}` is not in the code, which destructures the value.                 | Documentation corrected                                                 |
| `StorageTextureNode.store`, `textureStore`                                                                                               | The documented default `null` is not in the code, so generating the shader fails.             | Open, repaired by [#431](https://github.com/bhouston/three.js/pull/431) |
| Constructors of `ViewHelper`, `MorphBlendMesh` and `Volume` in the examples                                                              | The constructor, or a later call, needs `domElement`, `geometry` or `arrayBuffer` and throws. | Open                                                                    |

The corrections of the first two rows are [merged into Three.js](https://github.com/mrdoob/three.js/pull/36146). [Required parameters documented as optional](#required-parameters-documented-as-optional) tells how a contract shows this. The fork also corrects types of results that can be `null`, such as that of `getMRT`.

### Extreme numbers

**These can wait.** They show limits of the arithmetic. No case has a visible effect at the scale of a typical scene, so none has a rating.

| Method                                                                                           | Input and result                                                                                    | Fork  |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ----- |
| `Line3.closestPointToPointParameter`, `closestPointToPoint`                                      | The end of a segment of length 1e200 or 1e−200 has the parameter NaN or 0 instead of 1.             | Open  |
| `MathUtils.mapLinear` between the ends                                                           | Mapping [0, 1e200] onto itself gives infinity in the middle. With subnormal numbers it gives 0.     | Open  |
| `MathUtils.inverseLerp`, `smoothstep`, `smootherstep`                                            | The middle of [−1e308, 1e308] gives 0 instead of 0.5.                                               | Open  |
| `Sphere.containsPoint`                                                                           | With a radius of 1e200, a point outside counts as inside.                                           | Open  |
| `Vector2` and `Vector3.angleTo`                                                                  | A vector of length 2^300 or 2^−300 has the angle π/2 with itself.                                   | Open  |
| `MathUtils.floorPowerOfTwo`, `ceilPowerOfTwo`                                                    | The integers next to 2^49 are rounded past the input.                                               | Open  |
| `Ray.intersectsPlane`                                                                            | A slope and a distance near 1e−300 multiply to zero, so a hit is missed.                            | Open  |
| `Box2` and `Box3.getCenter`                                                                      | A box of one point near ±1e308 has an infinite center.                                              | Open  |
| `lerp` and `lerpVectors` of `Vector2`, `Vector3` and `Vector4`, `Color.lerp`, `Color.lerpColors` | From 1e16 to 1, weight 1 gives 0. Opposite extremes give NaN at weight 0.                           | Fixed |
| `MathUtils.mapLinear`, `inverseLerp` at the ends                                                 | The end of the range is lost at 1e16 or near 1e308.                                                 | Fixed |
| `LinearInterpolant.interpolate_`                                                                 | Key times of ±1e308 give 0 instead of 0.5 in the middle.                                            | Fixed |
| `CatmullRom`                                                                                     | At 1e16 the endpoint is 4 instead of 1. At 1e308 it is NaN.                                         | Fixed |
| `RectAreaLight.power`                                                                            | With an intensity or a width of 1e308 the getter gives infinity and the setter stores 0.            | Fixed |
| `cubicBezierSlope`, an internal helper                                                           | Control points near ±1e308 give NaN at an endpoint. We do not know a public call that reaches this. | Fixed |

### Ellipse sampling can loop forever

The [original loop](https://github.com/mrdoob/three.js/blob/66e8c9b1d96946332886b8d14f13aff911b8efc1/src/extras/curves/EllipseCurve.js) adds or subtracts one turn at a time. With start angle 0 and end angle `1e20` or `-1e20`, the update rounds back to its input. A child process running `getPoint(0.5)` timed out for each sign. The [fork correction](https://github.com/bhouston/three.js/pull/443) bounds the work and tests the distinction between a zero sweep and complete turns. After that change, 13 turns produced a tiny positive remainder. The [follow-up](https://github.com/bhouston/three.js/pull/444) checks for a safe integer multiple of a full turn before reducing the angle. This is a runtime regression test. Only the line curves gained proofs in this change.

### Observations that are not bugs

[Layer 31](#layer-31-has-two-numeric-representations) has a signed and an unsigned form with the same meaning. [`ImageBitmapLoader.abort`](#cancellation-during-image-decoding-118) stops a fetch but not the decoding after it, as documented. [`getVectorLength`](#gpu-buffer-layout-interleaving-and-update-ranges) did not state its units. A missing proof or an inconclusive result of the solver is not a bug either.

### Before a patch goes upstream

The maintainer of the fork decides what is proposed upstream.

1. Reproduce the case on the current `dev` branch and look for an existing issue. Record the revision, a small public call, the expected and the observed result, and a call that works. Use new objects for each call.
2. Add a failing unit test. Change one behavior per branch, without contracts and generated files. Check the returned object, the inputs that must not change and the ordinary calls.
3. Read and explain the patch yourself, as the [AI policy of Three.js](https://github.com/mrdoob/three.js/blob/dev/.github/CONTRIBUTING.md#ai-policy) asks.

## Coverage and assumptions

VerifyScript verifies **908 of 3,909 eligible declarations (23.2%)** of the fork. This includes 381 of 541 math functions and methods (70.4%), 430 of 3,178 functions and methods outside math (13.5%) and 97 of 190 accessors. Constructors and static members are excluded from the 3,909.

The contracts cover all nine coefficient vectors in `SphericalHarmonics3.add`, `addScaledSH` and `lerp`, projection onto a plane in `Vector3.projectOnPlane`, and nonnegative squared distance for `Ray.distanceSqToPoint` with finite inputs and projection. Other checks cover polygon predicates, node precision and packed texture formats. The static method `LoaderUtils.extractUrlBase` is checked separately and excluded from the count.

These numbers depend on the following:

- **Contracts written for this project in a fork, not inferred.** The fork's `src` has 3,268 `@ensures` and 689 `@requires` lines. A declaration counts only against its own contract. Many contracts restate the implemented formula, for example `addVectors` ensures `Object.is(this.x, old(a.x) + old(b.x))`. Such a proof mainly establishes evaluation order and safety under aliasing, not that the formula is the right one. Independent properties, where stated below, are called out separately.
- **Isolated, float64 checking.** Checks run in isolated mode under binary64 arithmetic. The model assumes stable object references and data fields, static dispatch, and no proxies or arbitrary callbacks. Getters that return an expression over fields are expanded; other getters are rejected. Sine, cosine, tangent, acos and atan2 are abstract functions; square root is assumed correctly rounded. Constructors are excluded and not checked. Matrix proofs assume ordinary dense numeric arrays, and buffer proofs assume stable Float64Array storage. Many proofs also require distinct destination objects or a state-preserving change callback. See [Verification model and remaining gaps](#verification-model-and-remaining-gaps).

## Declaration coverage and blocker tracking

Run `npm run check` from the verification directory. Open `coverage/three/index.html` to search for a declaration, filter by status or kind, expand directories and files, and follow links to exact source lines. CI publishes it in the `three-coverage` artifact alongside `results.json` (IDs, diagnostics and counts) and `changes.md` (gains and regressions).

This inventory includes top-level function declarations and top-level class members in src JavaScript files. Constructors, static and computed members are explicit exclusions. Nested functions, expressions and object literals are outside the inventory.

Only a successful isolated check with a nontrivial postcondition counts. Missing contracts do not imply frontend support. No speculative syntax classification is made for untested bodies. The first local diagnostic determines the primary blocker for a contracted declaration. Solver inconclusiveness is grouped with timeouts. Unmatched failures remain unclassified or unchecked. Counterexamples require replay before being called bugs.

The tracked baseline stores the fork revision, SHA-256 of sorted source paths and contents, and verified IDs. CI fails on source drift or a lost proof. For an intentional update, run `npm run check` on the changed source to produce a candidate baseline. Compare the old IDs with `coverage/three/baseline.txt`, review every loss, set the first line to the new study branch commit and replace `scripts/three-baseline.txt`. Rerun the check and include the delta in the PR.

### Feature checklist

- [ ] Show a positive proof and a failing mutation with the same assumptions.
- [ ] Run on the pinned fork where feasible. Label adapted fixtures and runtime-only tests separately.
- [ ] Report newly verified and regressed declarations and remaining blockers.
- [ ] Record confirmed bugs here with revision, reproducer, expected and actual behavior, and fix status.

## What a math proof means

A passing declaration satisfies its written postconditions for inputs meeting its preconditions under the model below. Some contracts verify a formula component by component. Stronger checks ask independent questions, such as whether interpolation returns its endpoint, whether a result lies in range or whether a method still works when an input doubles as the output. Proving the formula alone can miss all three.

## Fixes in the annotated fork

### A destination overwrote a live input

| Methods                     | What went wrong                                                                                                                                                           | Change and evidence                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Line3.at`                  | For endpoints (1, 2, 3) and (5, 6, 7), writing the midpoint into the start returned (4, 4, 4) instead of (3, 4, 5). The last addition read the scaled delta as the start. | [Use lerpVectors](https://github.com/bhouston/three.js/commit/d197f0129755e55b4b0407ee66fca1d171d47634). With the coordinates supplied, VerifyScript selected the start as the failing target. The corrected component contracts pass. |
| `Ray.at`                    | Copying the origin into the direction destroyed the direction before scaling it.                                                                                          | Evaluate all three arguments to `target.set` before writing. Same discovery sequence as the line case. The solver selected the direction.                                                                                              |
| `Line3.closestPointToPoint` | The final interpolation repeated the destructive delta calculation when the target was the start.                                                                         | Delegate to the corrected `at`. The contract covers the projection, the clamping and a target that is an endpoint.                                                                                                                     |
| `Ray.closestPointToPoint`   | The target held an intermediate displacement, so reusing the origin or direction could change the projection and final addition.                                          | Compute the projection using a scratch vector and call `at` on the forward path. The contract covers both branches.                                                                                                                    |
| `Line3.set`, `Line3.copy`   | `line.set(line.end, line.start)` collapsed a segment to a point. A source line whose end is the destination start has the same problem.                                   | [Save the second vector's coordinates](https://github.com/bhouston/three.js/commit/8e56c33e070547a70dd3a4feb590bca418d6c580) before writing the first. Delegate copy to set. VerifyScript exposed the overlap and verified the fix.    |
| `Ray.set`, `Ray.copy`       | Writing the origin first destroyed an input direction shared with that origin.                                                                                            | Snapshot direction coordinates, then write the two vectors. Copy delegates to set. VerifyScript checked the same entry-value guarantees across calls.                                                                                  |

For the setters, the receiver must have two distinct destination vectors. A single object cannot simultaneously store two different values. Arguments may refer to either destination. The key contract is `Object.is(this.end.x, old(end.x))`. Without `old`, the comparison can read the same overwritten coordinate twice. For numbers, `Object.is` accepts a copied NaN and detects a change between positive and negative zero. Object identity uses `===`.

### Floating-point interpolation lost exact endpoints

[The endpoint patch](https://github.com/bhouston/three.js/commit/265c8e640ca0cc7d49a8105fe31ac0fe31cb8d6e) selects the endpoint before evaluating arithmetic that could overflow or round away the answer.

| Methods                                                                                                    | Failure                                                                                                                                                                                      | Fix                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Vector2`, `Vector3`, `Vector4` methods `lerp` and `lerpVectors`, plus `Color.lerp` and `Color.lerpColors` | For a component going from 1e16 to 1 at weight 1, subtraction rounds to −1e16 and the sum becomes 0. Opposite extreme finite inputs can overflow the difference and produce NaN at weight 0. | Return the chosen component directly at 0 and 1. Preserve the original evaluation order elsewhere. VerifyScript confirmed the supplied cancellation example and checked the endpoint branches. |
| `MathUtils.mapLinear`                                                                                      | Mapping 1 from [0, 1] to [1e16, 1] loses the final 1. A large intermediate product can also overflow before division.                                                                        | Return the matching output endpoint directly. The contract requires an increasing input interval.                                                                                              |
| `MathUtils.inverseLerp`                                                                                    | For opposite finite extremes, both differences at the upper endpoint can overflow. Infinity divided by infinity gives NaN.                                                                   | Handle equal bounds and the first endpoint as 0, then the second endpoint as 1.                                                                                                                |

The separate scalar `MathUtils.lerp` uses weighted terms and has a finite-input endpoint proof with `===`. That proof does not require signed-zero preservation. No general interpolation error bound has been established.

### Required parameters documented as optional

The tags of `Matrix3.set` and `Matrix4.set` mark every argument as optional, as in `@param {number} [n11]`, but the methods store each argument in `elements` without a default or a test. `new Matrix3().set()` therefore holds nine `undefined` values, and its determinant is NaN. The contracts of both methods do not verify until the JSDoc is corrected, which is how this was found: VerifyScript rejects the first store, because a value that may be `undefined` does not fit an array of numbers. The code is right for every caller in the library, so the correction only removes the brackets. It is merged into Three.js in [mrdoob/three.js#36146](https://github.com/mrdoob/three.js/pull/36146), which also corrects `Frustum.set`, `Audio.setPlaybackRate`, `OBB.set` and three methods of `NodeBuilder`. The matrix constructors test their first argument, so theirs stay optional.

## Independent property checks (#110)

At [a0914b2](https://github.com/bhouston/three.js/blob/a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7/src/math/Sphere.js), a sphere centered at the origin with radius `1e200` accepts the point `(2e200, 2e200, 2e200)`. Every coordinate alone exceeds the radius. Both the squared distance and the squared radius overflow to infinity, so the existing formula contract passes. The suggested axis bounds fail directly on the fork's `Sphere.containsPoint` and Node reproduces the result. This bug is open.

Run `npm exec -- tsx scripts/check-three-regressions.ts` to repeat that check and an `inverseLerp` failure. The latter extracts the unchanged declaration and original JSDoc from MathUtils. Its formula contract verifies, then the suggested symmetric midpoint requirement fails with result 0 instead of 0.5.

The same script samples the following properties on the fork at runtime. These samples do not establish general proofs.

| Operation            | Sample and criterion                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normalize            | Vector (0.3, 0.4, −0), unit length within 1e-12                                                                                                         |
| Copy and clone       | Same components including signed zero, distinct clone                                                                                                   |
| Invert and transpose | Nonsingular upper triangular matrix with diagonal (2, 3, 1) and one off-diagonal 1, product with inverse within 1e-12 per entry, exact double transpose |
| Array round trip     | Ordinary array at offset 1, exact components and unchanged first and last cells                                                                         |
| Add then subtract    | Distinct vectors with components in [−1, 1], absolute error at most 1e-15 per component                                                                 |

## Counterexamples when inputs are shared

We checked temporary copies of the sources with the relevant alias restriction replaced by the listed input and with entry values in the expected result. The checker read JavaScript source without executing Three.js. The next section describes how the fork repairs each one.

| Affected methods                             | Counterexample and cause                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Triangle.getMidpoint`                       | Set the x coordinates of a, b, c to 1, 2, 0 and write to c. The partial sum overwrites c with 3. Adding c again gives 6 and the returned coordinate is 2 instead of 1.  |
| `Triangle.set`, `Triangle.copy`              | When the second input is the first destination, writing 0 into the first vector destroys the second input's 1. The third input can also overlap an earlier destination. |
| `Box2.set`, `Box3.set`, both `copy` methods  | The incoming maximum is the destination minimum. Copying a minimum of 0 destroys the previous maximum of 1.                                                             |
| `Box2.translate`, `Box3.translate`           | Translate [1, 3] by its minimum. The offset becomes 2 before the upper addition, giving 5 instead of 4.                                                                 |
| `Box2.expandByVector`, `Box3.expandByVector` | Expand [1, 3] using its minimum. Subtraction changes the expansion to 0, leaving the maximum at 3 instead of 4.                                                         |
| `Box2.union`, `Box3.union`                   | The receiver has inverted bounds [1, 0] and the other box is [0, 1]. Its maximum shares the receiver minimum. The first write changes 1 to 0, losing the upper bound.   |
| `Plane.setFromNormalAndCoplanarPoint`        | Pass the old normal (0, 1, 0) as the point and (1, 0, 0) as the new normal. Copying first makes the constant −1 instead of zero.                                        |
| `Line3.applyMatrix4`                         | Both endpoints refer to the same vector at x = 1. Translating by +1 transforms it twice, yielding 3 instead of 2.                                                       |
| `MathUtils.smootherstep`                     | With x = 0.999999, min = 0, max = 1, VerifyScript refuted `result <= 1` and returned 1.0000000000000018.                                                                |

## Repairs for those counterexamples

[Three.js 5533c77](https://github.com/bhouston/three.js/commit/5533c7782393d1eb88f0c6d4f1e2ce5dbe19459c) incorporates the following changes on the annotated fork.

| Methods                                                             | Change and checked guarantee                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Box2` and `Box3` setters, copies, translation, expansion and union | Save the maximum, offset or expansion before modifying the minimum. Copies delegate to the setter. VerifyScript checked the original-input component guarantees without the restrictions on source overlap. The two destination vectors must still be distinct.                                                                     |
| Both boxes' `clampPoint`                                            | Evaluate each clamped coordinate before writing the target. Both bounds are read through `old` in the contract. Either bound can receive the result.                                                                                                                                                                                |
| `Triangle.set`, `copy`, `getMidpoint`                               | Snapshot the second and third vectors for set, delegate copy, and evaluate the three sums before writing the centroid. The centroid proof allows any vertex as output.                                                                                                                                                              |
| `Plane.setFromNormalAndCoplanarPoint`, `projectPoint`               | Compute the constant or distance first and evaluate projection coordinates before writing. The proofs allow the old normal as the supplied point or destination.                                                                                                                                                                    |
| `Line3.applyMatrix4`                                                | Transform the start, then transform the end only if it is a different object. The first component equations also cover the shared endpoint.                                                                                                                                                                                         |
| `Sphere.clampPoint`                                                 | With radius 1, center (0, 0, 0), point (2, 0, 0) and the center as output, the original outside branch returned x = 0 instead of 1. VerifyScript confirmed the error. Compute the displacement before writing and set all coordinates together. The proof covers both branches and the shared target.                               |
| `Matrix3.transposeIntoArray`                                        | When the array is the matrix storage and cells 1 and 3 hold 1 and 2, the first write destroyed the 1 needed later. VerifyScript found that cell 3 became 2. Saving the three coordinates that would be overwritten proves every transposed cell for shared and separate storage. Separate storage also leaves the source unchanged. |
| `MathUtils.smootherstep`                                            | Clamp the rounded polynomial to [0, 1]. VerifyScript checked the exact clamped formula and the independent range guarantee for every non-NaN result. An infinite difference can still make normalization produce NaN.                                                                                                               |

## Harmonic sampling and angle conversions

The [harmonic sampling change](https://github.com/bhouston/three.js/commit/654a2c30ea2a337a4c6d7c0e31b077a9d73126b9) addresses an output overlap. Both `SphericalHarmonics3.getAt` and `getIrradianceAt` wrote to the target while still reading coefficients. Reusing any of coefficients 1 through 8 could corrupt the sum. The fork computes the weights and evaluates all three weighted sums before the single write. VerifyScript checked the rounded expressions against the original coefficients with no target exclusions. This establishes the evaluation order and preservation of inputs until their last read. It does not establish the physical accuracy of the coefficients.

The matrix contracts include element equations and, where required, a guarantee that input arrays stay unchanged. The degree and radian conversions check signed zero, the half-turn conversion and the rounded scaling expression. `Quaternion.angleTo`, `Vector3.applyNormalMatrix`, `Vector3.transformDirection`, `Ray.applyMatrix4` and `Sphere.applyMatrix4` have checked contracts. For expensive preconditions the checker first tries a concrete satisfying input. That input is used only to establish that the preconditions admit a solution. All postconditions are checked with symbolic inputs.

## Active camera counts

`FrustumArray.containsPoint` and `intersectsSphere` have verified contracts for a pool of two six-plane frustums with zero, one or two active views. The result must agree with the disjunction of the active views’ plane tests. A cached inactive view cannot change it. A negative verifier fixture deliberately scans the whole pool and fails this guarantee. No Three.js defect was found in these two methods. Larger pools and initialization from cameras remain outside these contracts.

## Quaternion notifications

Ten quaternion methods, including multiplication in both orders, are verified subject to `@requires preservesState( this._onChangeCallback )`. The callback must return normally and preserve the modeled fields and method bindings. The empty prototype alone cannot establish this requirement because applications can replace it. The checker rejects wrappers that fail to carry the same obligation. These proofs say nothing about the correctness of arbitrary user callbacks.

### Notification permissions (#115)

`tests/quaternion.test.ts` extracts the pinned Quaternion setter into an adapted class with a callback authorized to write only `this.count`. Its component postconditions hold even with an arbitrary new count. A replacement writing `_x` through a captured receiver is rejected. Running the unmodified fork with both replacements confirms that the second changes the requested x value from 1 to 9. This violates the notification assumption and is not a new fork bug.

## Box construction and Bézier slopes

VerifyScript found the same aliasing bug in `Box2.setFromCenterAndSize` and `Box3.setFromCenterAndSize`. Let the center, size and lower bound be the same vector of ones and use a distinct upper bound. Writing the lower bound first changed the center to 0.5 on each axis. The upper bound became 1 instead of 1.5. Both methods now snapshot the center before updating either bound. The contracts still require distinct lower and upper bound vectors, since one vector cannot hold two different results.

In `Box3`, the existing `_vector` is passed to an external `getVertexPosition` implementation. The verified methods use the private `_v0` instead. This avoids assuming that a vector passed to an external callback remains private.

The proofs assume that a declared temporary object stays private and that no callback reenters while it is in use. Each read must follow initialization during the call.

VerifyScript also refuted the endpoint slope guarantee for the internal helper `cubicBezierSlope(0, 0, 0, 1e308, -1e308)`. Subtracting the two distant controls overflows. Multiplication by the zero weight then gives NaN instead of the expected slope of zero. The fork evaluates the endpoint derivative directly at 0 and 1, and preserves the original formula elsewhere. Both endpoint derivatives and the cubic value helper's finite-input endpoints were checked. This does not establish that ordinary public interpolation calls can reach this extreme input.

### Endpoint projection at extreme scales

For a line from the origin to `(x, 0, 0)`, projecting the end onto the segment should give parameter 1 and the end itself whenever x is finite and nonzero. We checked `line.closestPointToPointParameter(line.end, true)` and `line.closestPointToPoint(line.end, true, new Vector3())` with a fresh output vector.

| x      | Parameter | Closest point   | Cause                                                                        |
| ------ | --------- | --------------- | ---------------------------------------------------------------------------- |
| 1      | 1         | (1, 0, 0)       | Control case                                                                 |
| 1e200  | NaN       | (NaN, NaN, NaN) | The projection and squared length both overflow, giving Infinity / Infinity. |
| 1e-200 | 0         | (0, 0, 0)       | The squared length rounds to zero, selecting the degenerate segment branch.  |

The clamped parameter contract excludes a NaN quotient for nonzero squared length. The zero-length branch describes the computed squared length, which can vanish for a nonzero displacement. The regression script exercises all three cases.

### Flat time tangents in Bézier interpolation

The public `BezierInterpolant.evaluate` can return a value far from the curve near a horizontal time derivative. Use a scalar track with times and values both equal to `[0, 1]`. Set `outTangents` to `[0, 1 / 3, 0, 0]` and `inTangents` to `[0, 0, 0, 2 / 3]`. The control points give time `x(s) = s³` and value `y(s) = s` up to rounding. At time `2 ** -21`, the expected value is `2 ** -7` (0.0078125). With either Float32Array or Float64Array storage, the fork returns `2 ** -21` (about 0.000000477).

The initial parameter estimate equals the query time. Its time derivative is `3 * 2 ** -42`, below the solver's `1e-10` cutoff. The Newton loop exits with a large residual relative to the query. At time 0.0001 the same curve exhausts its eight iterations and returns about 0.06439 instead of 0.04642. [A patch](https://github.com/bhouston/three.js/pull/397) handles both cases. The runtime check in `check-three-regressions.ts` exercises the first case and a control at time 0.125. This is a runtime finding. A separate abstract loop counterexample did not establish a failure of the parameter range.

## Branches, early returns and fixed loops

VerifyScript follows each branch with its own record of writes and merges values through object aliases. An early return bypasses subsequent writes. The `@snapshot` tag names an expression evaluated at method entry. Snapshots can refer to earlier snapshots, so matrix contracts can name minors and cofactors without repeating them or assuming their values.

- **Box intersection.** In `Box2.intersect` and `Box3.intersect`, let `this.min` and `box.max` be the same vector with x = −0. Give `box.min` x = +0 and `this.max` x = 1. The first update computes max(−0, +0), changing the second input to +0. The upper bound then becomes +0 instead of −0. The geometric extent is unchanged, but `Object.is` detects the lost sign. The fork reads the incoming maximum before either update. VerifyScript checked both the component equations and the empty-box fallback for non-NaN bounds and distinct destination vectors.
- **Matrix inversion.** The contracts for `Matrix3.invert`, `Matrix4.invert` and `Matrix3.getNormalMatrix` check each output cell against the rounded cofactor calculation. When the computed determinant is zero, the result must be the zero matrix. These checks do not establish that a floating-point product with the original matrix is exactly the identity or bound error for ill-conditioned inputs.
- **Projection and normalization.** The proofs for `Vector3.projectOnVector` and `Quaternion.normalize` distinguish the zero denominator or norm from the regular calculation. Quaternion normalization still requires a state-preserving notification.
- **Harmonic coefficients.** `SphericalHarmonics3.zero` permits repeated coefficient references. The `scale` contract requires nine distinct vectors. If a caller replaces the second coefficient with the first and scales by 2, an initial coordinate of 1 becomes 4 instead of 2. VerifyScript confirmed the double update. The constructor creates distinct vectors. The contract records that requirement for externally modified arrays.

## Inference on a strided box scan

At a0914b2, `Box3.setFromArray` advances three positions per iteration. In the [integer traversal model](https://github.com/bhouston/verifyscript/blob/63914977370343890590d256b7cfca4979c245cd/tests/strides.test.ts), the original guard allows an out-of-bounds read on incomplete vertices. A final index of 3 for length 1 invalidates the old inclusive bound. The checker proves alignment and an overshoot of at most two positions instead. Requiring a multiple of three or guarding the third coordinate proves all three reads safe. The emitted guarded scan consumes zero elements for lengths 0–2 and three for lengths 3–4. The model omits box mutation and adds no direct proof of the fork method.

## Interval search and prefix checks (#112)

A linear reference search proves termination, a prefix of positions at most `t`, and a first greater position or end sentinel. For eleven integer queries on eight sorted keys, the emitted reference agrees with the pinned `DiscreteInterpolant.evaluate` on the clamped sample index. This comparison exercises the inherited search at runtime. The original labeled forward and reverse scans, cache updates, binary partition invariant, unsigned midpoint arithmetic and termination across those paths remain unverified.

See the traversal and loop inference tests in the VerifyScript repository. Separate synthetic cases cover nested scans, early returns, a maximum reduction and a quantified transformation check on two read-only arrays. Skipping the first output comparison loses the prefix invariant. This abstract counterexample does not establish a new Three.js bug.

## Euler angle and order preservation

VerifyScript treats explicitly declared string fields and parameters as opaque values. It can check strict equality, copying and entry values without enumerating the six standard orders. The contracts for `Euler.set`, `copy` and `setFromVector3` check the returned receiver, each angle with `Object.is`, and the order. They assume the change callback preserves state. The supplied or defaulted order is the parameter value at entry. The proof of `equals` requires agreement on all three angles and the order, using JavaScript strict equality.

A deliberately incomplete equality check in a checker fixture admits a counterexample with matching angles and unequal orders. The annotated Three.js implementation passed. These proofs do not establish that an order is valid or that rotation conversions are correct.

## Overflow in linear interpolation at extreme finite times

The original `LinearInterpolant.interpolate_` used `(t - t0) / (t1 - t0)`. A contract that restates this formula passes even when the formula is wrong. We instead asked VerifyScript to prove an independent midpoint value for the first component. With `t0 = -1e308`, `t1 = 1e308`, `t = 0` and samples `[0, 0, 0]` and `[1, 0, 0]`, the solver rejected the expected value 0.5. A second check proved the original result was 0. The denominator overflows to positive infinity while the numerator remains finite.

The [fork fix](https://github.com/bhouston/three.js/commit/9141713b4f1d) keeps the original operation order for finite spans. When the span is nonfinite, it halves each time coordinate before subtraction. VerifyScript verified the corrected first component at three positions.

| Time   | Expected and verified |
| ------ | --------------------- |
| -5e307 | 0.25                  |
| 0      | 0.5                   |
| 5e307  | 0.75                  |

`npm run check` runs these independent obligations on temporary copies of the pinned method with specialized JSDoc. The other components are unconstrained. Separate queries let the solver simplify exact inputs. A combined conditional formulation exceeded the solver budget.

The general contracts cover one interval between two three-component samples in stable, disjoint Float64Array views. They verify the returned buffer, exact component expressions and static index bounds. The checker expands the inherited call from `DiscreteInterpolant.interpolate_` to `Interpolant.copySampleValue_` and verifies its preconditions. Both passed. The linear formula proof gives no general error bound. Public `evaluate`, overlapping views, Float32Array rounding, other strides and arbitrary sample counts remain outside these proofs.

## Related fixes on separate Three.js branches

The following changes are on separate branches of the fork.

- The patches for [`Line3`](https://github.com/bhouston/three.js/pull/395) and [`Ray`](https://github.com/bhouston/three.js/pull/396) start from the upstream code. The one for `Ray` also delegates the optional ray output in `Ray.distanceSqToSegment` to `at`. Copying the origin first can overwrite a direction used as output.
- [Math target patch](https://github.com/bhouston/three.js/pull/378) contains the remaining changes in this table.

| Methods                                                             | Input destroyed by a write                                                                     | Separate fix                                                                                           |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `Box2.clampPoint`, `Box3.clampPoint`                                | Copying the point into either bound loses the clamp limit.                                     | Compute all clamped coordinates before calling set.                                                    |
| `Plane.projectPoint`                                                | Copying into the normal changes the distance and projection.                                   | Evaluate the distance and projected coordinates before writing.                                        |
| `Sphere.clampPoint`                                                 | Copying an exterior point into the center destroys the reference for the radial offset.        | Compute the scaled displacement separately, then add it to the original center.                        |
| `Triangle.getMidpoint`, `Triangle.getNormal`                        | The midpoint loses c. The normal calculation can lose a or b before computing the second edge. | Save the partial sum or the other edge first.                                                          |
| `Triangle.getInterpolation`, `Triangle.getInterpolatedAttribute`    | Clearing the target can erase a vertex value or the barycentric weights.                       | Form the weighted result per coordinate or snapshot the three weights before clearing.                 |
| `SphericalHarmonics3.getAt`, `getIrradianceAt`                      | Reusing coefficients 1 through 8 overwrites a term before accumulation reaches it.             | Accumulate in a scratch vector, then copy out.                                                         |
| `LineCurve` and `LineCurve3`, including `getPoint` and `getPointAt` | Copying the second endpoint into the first before subtraction loses the first point.           | Interpolate with lerpVectors.                                                                          |
| `Capsule.getCenter`, `OBB.clampPoint`                               | The capsule loses its start. The oriented box loses half sizes.                                | Use addVectors for the capsule and finish the three clamped projections before writing the box result. |

## Verification model and remaining gaps

- The class and method work projects tagged JavaScript into scalar proof obligations. Calls use declared implementations and check preconditions at the point of use. Imported modules are read as source. Dynamic dispatch, proxies, getters with side effects and arbitrary callbacks are outside this model.
- The mutation and alias work tracks ordered field writes, entry snapshots, reference identity and shared storage. It assumes stable object references. Matrix proofs use declared lengths and ordinary dense writable arrays of numbers. They exclude typed-array coercions and arbitrary dynamic indexing.
- The numeric work models binary64 arithmetic, signed zero, NaN, infinities, integer rounding and numeric fallback. Square root is assumed correctly rounded. Sine, cosine, acos and atan2 are deterministic abstract functions with library constraints. Matching expressions do not establish trigonometric accuracy, real-number identities or exact unit length.
- The geometry, vector and matrix work checks component equations, bounds, copies, transforms, transposes, products and caller-visible effects. An inconclusive solver result is neither a proof nor a counterexample. The checker counts declarations with all stated obligations discharged. The math and non-math tallies count top-level function declarations and methods of top-level classes including static methods, and report accessors separately. The 3,909-declaration inventory instead includes accessors and excludes static members. Both exclude constructors and nested functions.

Array transfers cover supplied dense numeric arrays at the declared width and zero offset. Default array allocation and arbitrary offsets remain outside these proofs. Frustum contracts assume six stable plane references. The checker expands fixed-size scans, checks valid numeric component selectors and tracks guarded writes. A formula involving abstract trigonometric results should be read under the library assumptions.

The remaining gaps include callbacks with unknown effects, Euler rotation conversions, overloaded arguments, escaping or reentrant temporary objects, branches returning different objects, general typed buffer access and loops without a proven bound. The two verified declarations in BezierInterpolant.js are internal helpers. The interpolation proofs cover internal methods. Public interval selection in `evaluate` remains unverified.

## Beyond math

The scanner counts top-level JavaScript functions and methods of top-level classes throughout `src`, with math counted separately. A verified method can have a narrow input domain. Among the checked methods are layer masks, camera film dimensions, buffer attribute access, spline endpoints, light power conversions, object translation and timers. `npm run check` lists them all.

### Layer 31 has two numeric representations

Stronger trial contracts asked whether `set` always stores the signed shift and whether `enable` always stores an unsigned word. VerifyScript rejected both with initial mask zero and layer 31. The first method stores 2147483648 and the second stores −2147483648. Both represent the same bit. The membership contracts passed, so the fork keeps the behavior. Compare masks after `>>> 0` when unsigned equality is intended. We corrected the `disable` parameter description, which said “enable”.

### Cancellation during image decoding (#118)

At [a0914b2](https://github.com/bhouston/three.js/blob/a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7/src/loaders/ImageBitmapLoader.js#L175-L224), `ImageBitmapLoader.abort()` aborts the fetch signal. Once decoding has begun, resolving the decoder still puts the bitmap in the enabled cache and fulfills `loadAsync`. This is a limit of fetch cancellation. The documented guarantee covers ongoing fetches, so this observation does not establish a violation of the loader contract.

Run `npm exec -- vitest run tests/three-runtime.test.ts`. The runtime test calls the actual loader with controlled fetch and decoder promises. It aborts after decoder entry and before resolving the decoder, without timers or rendering. `load` and `loadAsync` have no contract, so this adds no proof.

### Limits of camera and keyframe proofs

VerifyScript reads the imported angle conversion constant and treats tangent as a deterministic abstract function. The focal-length proof checks the expression and the call to `getFilmHeight`. It gives no accuracy bound for tangent. Proving the arctangent precondition for effective field of view exceeded the solver budget.

Wider symbolic length claims for `KeyframeTrack.getValueSize` exceed the solver budget. The checked case describes a two-key vector track.

### Limits of buffer attribute proofs

Reads and scalar writes on `BufferAttribute` are checked for a stable Float64Array with two four-component vertices, index 1 and normalization disabled. The multi-component writes cover any complete row in stable, unnormalized Float64Array storage. Each contract also checks that the other cells keep their values. Float32 storage and normalized conversions are outside these proofs.

### Spline cancellation and signed zero

We asked whether the original `CatmullRom(t, p0, p1, p2, p3)` always returns the exact selected control point at each endpoint. VerifyScript rejected the claim even with small finite inputs.

| Arguments             | Original result     | Required result |
| --------------------- | ------------------- | --------------- |
| `(1, 0, 1, 0.1, 0)`   | 0.09999999999999987 | 0.1             |
| `(1, 0, 1e16, 1, 0)`  | 4                   | 1               |
| `(0, 0, 1e308, 0, 0)` | NaN                 | 1e308           |

At the upper endpoint, rounding prevents the cubic terms from cancelling exactly. At the lower endpoint, overflow creates an infinite coefficient that is multiplied by zero. The quadratic and cubic Bézier functions also lost the sign of a first control point of −0 when the remaining points were 1 and `t` was zero. VerifyScript established a result of +0 for both. This difference is observable with `Object.is` and reciprocal arithmetic.

The fork now returns the corresponding control point directly at zero and one. Both endpoint contracts pass for each exported function. The interior calculations are unchanged. There is no proof of a general interpolation error bound.

### Rectangular light power overflow

A formula contract alone would allow the original intermediate overflow. We checked the actual getter and setter against independently arranged finite expressions. The checker confirmed both original results and both repaired values.

| Operation and finite inputs                              | Original     | Verified repair   |
| -------------------------------------------------------- | ------------ | ----------------- |
| Read power with intensity 1e308, width 2 and height 0.25 | +Infinity    | `5e307 * Math.PI` |
| Set power to 1e308 with width 1e308 and height 2         | Intensity +0 | `0.5 / Math.PI`   |

In the getter the product of intensity and width overflowed before height could reduce it. The repair multiplies the dimensions first when that intermediate overflows for finite factors. In the setter the area conversion factor overflowed and the division yielded zero. The repair divides by π and then each dimension in sequence when the scale overflows for finite inputs. The ordinary finite path keeps its operation order. The independent checks run in `npm run check` alongside the interpolation cases, without counting the same declarations twice. Neither repair proves accuracy for every magnitude or eliminates underflow.

### An ancestor can become its own descendant (#121)

Run `npm exec -- tsx scripts/audit-scene-traversal.ts`. At a0914b2, take two new `Object3D` instances, call `a.add(b)`, then `b.add(a)`. [Object3D.add](https://github.com/bhouston/three.js/blob/a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7/src/core/Object3D.js#L822) checks for a direct self-add but accepts this ancestor. Each node becomes the other's parent and child. Traversal from `a` visits `a, b, a` before the audit callback stops it. The callback never changes the graph. Without that stop, the child calls repeat until stack exhaustion. Rejecting ancestors before detaching or adding a child would prevent this case.

This is a runtime reproduction. The [mutual induction tests](https://github.com/bhouston/verifyscript/blob/63914977370343890590d256b7cfca4979c245cd/tests/recursion.test.ts) prove parity over nonnegative integers, adding no direct scene traversal proofs. For `Object3D.traverse`, a decreasing subtree height requires finite acyclic child edges. A proof of exactly one visit per node also needs unique ownership or a visited set. Calls to user callbacks must preserve the child lists and the descent relation. Even a finite tree can exceed the JavaScript stack limit.

### Geometry indices, scene transforms and animation timing

**Index scans.** For a stable dense numeric array, `arrayNeedsUint32` returns true exactly when some element is at least 65,535. Three.js reserves that boundary for primitive restart. The checker matches the complete loop structure, including the empty case, initial index, bounds and unit step. The solver checks the comparison against the specification for an arbitrary element. For `arrayMin` and `arrayMax` it checks the update of an arbitrary accumulator. This induction rule covers all ordinary array lengths. The extrema require no NaNs, return the corresponding infinity on empty input and retain the first of tied signed zeros. Negative fixtures changing `>=` to `>` or `<` to `<=` exposed the missing boundary and the changed zero sign respectively. Neither deliberate change is in Three.js. The draw-range proof does not validate caller-supplied bounds against the index buffer.

**Local transforms.** The checker expands the vector operations in `translateOnAxis`, `translateX`, `translateY` and `translateZ`. The generic axis can be the position vector. The proof uses entry coordinates, distinct position and quaternion objects, stable quaternion reads, a private temporary and immutable private basis vectors. It checks the binary64 formula. Unit quaternion validity, normalization, parent transforms and arbitrary overrides remain open.

**Timing.** The contract of `Timer.update` states the previous and current times, the scaled delta, the elapsed time, and that the start time and the scale stay the same, for a null page-visibility handler. It does not verify, because the JSDoc lets a caller leave out the timestamp, and `timestamp - this._startTime` in the contract has no value then. `getDelta`, `getElapsed`, `getTimescale` and `setTimescale` verify.

### Symbolic component writes (#111)

The original VerifyScript component store tests checked the pinned fork. A width-one strided store contract, `stridedFloat64(view, stride, offset + component, 1, index)`, checks the actual `BufferAttribute.setComponent` and `InterleavedBufferAttribute.setComponent` bodies for every complete row and legal component in the unnormalized case. It proves safe integer arithmetic, the destination address and preservation at arbitrary other backing-store positions. An off-by-one address, a transient overflowing addition and a second write fail.

Runtime comparisons cover three (length, stride, offset, width) layouts (1, 1, 0, 1), (12, 6, 1, 3), and (35, 7, 5, 2), including nonzero byte offsets, Float32 rounding and normalized integer stores. Independent typed-array tests compare overlapping bulk copies with Node. These checks found no new fork bug.

### GPU buffer layout, interleaving and update ranges

**Vector length units.** The upstream description of `getVectorLength` promises a byte count without specifying the input unit. We asked VerifyScript whether the result always covers `count * vectorLength * 4` bytes if vector length counts 32-bit components. The checker rejected it with one vector of length five. A separate proof established that `getVectorLength(2, 4)` returns 16. Two four-component float32 vectors need 32 bytes. The function rounds each input length to a multiple of four and the total to a multiple of sixteen. It performs no component-to-byte conversion. The fork now states that the input and output use the same units. We found no renderer call site using this helper to allocate from component counts, so we retained the arithmetic. This is a documentation ambiguity with a possible allocation consequence, not an observed GPU overwrite.

**Alignment domain.** The direct length functions accept integers from zero through 4,294,967,295 in these proofs. The vector calculation covers counts through 4,000,000 and lengths through 1,024. These conservative bounds let the checker discharge both helper preconditions and prove that every intermediate is a safe integer. VerifyScript verifies minimal four-unit stride padding and sixteen-unit total padding. This does not certify a complete GPU layout standard or the size limits of a particular device.

**Interleaved storage.** The checked layout is a stable 12-cell Float64Array with stride six, offset one and four components per vertex, with normalization disabled. Index one selects the second vertex. Generic component access selects component two. Every contract checks the return value and all twelve cells, including padding on each side. Dropping or shifting the offset in checker fixtures failed the contract.

**Update ranges.** A structural rule checks the exact array operation. The symbolic proof checks the stored start and count. Existing entries survive a push, and clearing sets the same list's length to zero. This assumes a writable ordinary dense array and room to append. A fixture swapping the two parameters failed. The checked Three.js methods passed. Validation of user-supplied offsets and counts, texture row packing and actual GPU transfers remain open.

## Exceptional renderer cleanup

At a0914b2 the `DirectRenderPipeline.render` runtime test calls the fork method with a renderer double. It borrows the context node, calls render and restores the original node exactly once on success and on a thrown error. Tone mapping, color space and dithering are restored in both cases. No GPU is used. This does not exercise XR, background changes, callbacks, context replacement by another writer or failures in the property setters.

The test is in `tests/three-runtime.test.ts`. The method has no contract, so this adds no proof. The test found no fork bug.

## Reproduce the checks

From the study branch root, install the verification dependencies and run the source checker.

```sh
cd verification
npm ci
npm test
npm run check
npm run vsc -- check --isolated --float64 ../src/math/Triangle.js
```

To reproduce the centroid failure at 0152311, copy the math source directory to a temporary directory. In the copy, replace the precondition on `Triangle.getMidpoint` with the following line and check the copied file with the same flags.

```js
 * @requires target === this.c && this.a.x === 1 && this.b.x === 2 && this.c.x === 0
```

For the smootherstep witness at 0152311, add `@requires x === 0.999999 && min === 0 && max === 1` and `@ensures result <= 1` to that function in a temporary copy of MathUtils.js. Both experiments deliberately ask for a property that fails on the indicated revision.

## Counterexamples you can run

The [regression script](scripts/check-three-regressions.ts) reproduces both problems on the pinned fork with ordinary JavaScript. These checks characterize the current behavior. A fix will need to change the implementation and update the expected results.

### A vector can be perpendicular to itself

For either `Vector2` or `Vector3`, construct `v = new Vector3(x)` or its two-dimensional equivalent with `x = 2 ** -300` or `x = 2 ** 300`. Each vector has exact, nonzero length `x`. In all four cases `v.angleTo(v)` returns `Math.PI / 2` instead of zero. The product of squared lengths underflows to zero or overflows to infinity before the square root. Both implementations need a calculation that avoids this intermediate product at extreme scales.

### Power-of-two rounding can cross the input

Let `p = 2 ** 49`. Both adjacent integers are exactly representable. On the tested Node runtime `Math.log2` rounds to 49 for both inputs, so applying floor or ceiling to the logarithm loses the distinction.

| Call                     |  Expected |  Observed |
| ------------------------ | --------: | --------: |
| `floorPowerOfTwo(p - 1)` | `2 ** 48` | `2 ** 49` |
| `ceilPowerOfTwo(p + 1)`  | `2 ** 50` | `2 ** 49` |

The lower bound exceeds its input and the upper bound falls below its input. A check against the original value can detect when a rounded candidate is on the wrong side.

## Ray.intersectsPlane misses a forward hit

The [pinned method](https://github.com/bhouston/three.js/blob/c414b7cb8698d66576414297b0922c72cc462346/src/math/Ray.js) compares the product of the slope and the distance to zero. A ray from `(1e-300, 0, 0)` with direction `(-1e-300, 1, 0)` meets the plane x = 0 at parameter 1. The direction has binary64 length 1. The product rounds to negative zero, so `intersectsPlane` says false. On the same inputs `distanceToPlane` returns 1 and `intersectPlane` returns `(0, 1, 0)`.

The arithmetic contract passes. A fixed-input guarantee requiring a hit fails on the original method body. [The regression check](scripts/check-three-regressions.ts) runs both the independent solver query and the three Node calls. Comparing the two signs directly would avoid this underflow. The fork still contains the bug.

## Open midpoint failures in MathUtils

Four interior cases are open. We checked the functions from [the annotated fork at 5fbb93e](https://github.com/bhouston/three.js/blob/5fbb93e4050c13fc874f58dea9d743870955c57e/src/math/MathUtils.js) in isolated float64 mode. Direct calls in Node reproduced the same results at that revision and at [ff0605d](https://github.com/bhouston/three.js/blob/ff0605da02af57a01fc83eaff344f43d4eef6f9c/src/math/MathUtils.js).

| Call                                   | Expected |  Observed |
| -------------------------------------- | -------: | --------: |
| `mapLinear(5e199, 0, 1e200, 0, 1e200)` |    5e199 | +Infinity |
| `inverseLerp(-1e308, 1e308, 0)`        |      0.5 |         0 |
| `smoothstep(0, -1e308, 1e308)`         |      0.5 |         0 |
| `smootherstep(0, -1e308, 1e308)`       |      0.5 |         0 |

The first call maps an interval onto itself. Multiplication overflows before division can recover the finite answer. In the other three calls the span overflows to positive infinity. The numerator stays finite, so the normalized coordinate becomes zero. Both smoothing polynomials should evaluate to one half at the center. Clamping their output cannot recover the lost input.

To reproduce the proof, copy the documented function into a temporary JS file and replace its contract tags while keeping the parameter annotations. For `smoothstep` and `smootherstep`, use

```js
/**
 * @param {number} x
 * @param {number} min
 * @param {number} max
 * @requires x === 0 && min === -1e308 && max === 1e308
 * @ensures midpoint: implies(x === 0, Object.is(result, 0.5))
 */
```

Run `npm run vsc -- check --isolated --float64 --json` with the file path. The failed clause is `midpoint`. For the other rows, bind each parameter to the corresponding table argument and check the expected result with `Object.is`. These checks ask for an independent mathematical value. Restating the implemented formula as a contract permits all four errors.

A possible repair is to normalize before multiplying and rescale the inputs when the span overflows. Check subnormal spans, signed zeros and endpoint behavior separately before changing the implementation.

### Adversarial replay at a0914b2

Run `npm run vsc -- explore-numerics scripts/three-numerics.mjs --seed 114 --budget 128 --gen-tests repro.mjs`, then `node --test repro.mjs`. Both commands intentionally fail on the pinned revision. The four MathUtils probes reuse the source bodies with fixed-input midpoint contracts. Bounded Node comparisons exercise those four methods, degenerate Box2 and Box3 centers, and a Vector3 interpolation endpoint. These probes add zero direct proofs.

Shrinking exposed underflow in addition to the known overflow. With `u = Number.MIN_VALUE`, `mapLinear(u, 0, 2*u, 0, 2*u)` returns zero on the fork. The identity map should return `u`. Its intermediate product rounds to zero.

The command executes trusted fixture code. Export a `properties` array with unique names and synchronous `accepts(x)` and `holds(x)` predicates. Each scalar can generate correlated inputs. Only properties setting `nonfinite: true` receive NaN and infinities. Optional `symbolic: { source, parameter }` supplies one isolated JavaScript contract and its scalar witness parameter. Only concrete runtime failures produce tests. The budget counts proposed inputs per property, including skips. Shrinking tries smaller boundary values then up to 64 halvings and reports its separate cost. Each test preserves one failing value per property, which may expose a different cause than the original witness.

## Sequence contracts and stronger checks on the fork

The [sequence patch](https://github.com/bhouston/three.js/pull/381) changes annotations only. `BufferAttribute` and `InterleavedBuffer` specify the entire appended record with `appended(this.updateRanges, {start, count})`. A valid push preserves the identity and order of the previous entries. The checker rejects an unmodeled write through an alias. [Sequence tests](https://github.com/bhouston/verifyscript/blob/63914977370343890590d256b7cfca4979c245cd/tests/sequence.test.ts) also exercise a two-push variant derived from the fork. The [bounded queue](https://github.com/bhouston/verifyscript/blob/63914977370343890590d256b7cfca4979c245cd/examples/isolated/queue.js) is a separate model. Three.js exposes its arrays publicly, so the queue's exclusive ownership assumption would need additional justification there.

| Feature                                                 | What was checked                                                                                                                                                            | Scope                                                                                                                                                                                                 |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Immutable records](https://github.com/bhouston/verifyscript/blob/63914977370343890590d256b7cfca4979c245cd/tests/record-results.test.ts) | Emitted width and height matched `Box2.getSize` for 2,401 combinations. Replacing height with width failed the height clause.                                               | Differential comparison with a record projection of a mutable target.                                                                                                                                 |
| [Proof imports](tests/three-proof-imports.test.ts)      | The extracted `MathUtils.clamp` body verified against an imported predicate and lemma. All 512 runtime triples agreed. A false lemma blocked emission.                      | Runtime inputs include values outside the proof domain. The native signature and proof modules are test fixtures.                                                                                     |
| [Generic callbacks](tests/three-growing-step.test.ts)   | A consumer processed real `BufferAttribute.addUpdateRange` records. A step of `count² + 1` guarantees growth. Omitting the increment failed for zero count.                 | The consumer converts counts to bigint. This checks a client of the fork, not a callback implementation in Three.js.                                                                                  |
| [Proof evidence](scripts/audit-three.ts)                | With finite endpoints and a non-NaN product, `damp` passes `t <= 1` to `lerp`. The only external assumption needed in a completed minimization was the `Math.exp` contract. | A temporary JSDoc change asks for that bound without restricting other uses of `lerp`. It establishes neither a lower bound nor a finite result. A timeout can leave the support marked conservative. |

## Binary64 interval checks (#113)

Run `npm exec -- tsx scripts/audit-bounds.ts` to compare ten matched arithmetic checks and exercise the pinned fork at a0914b2. The script reproduces both point-box failures below on Box2 and Box3. Both preserve the least positive and negative subnormal in the same test. The adapted correction computes the sum first and halves each operand separately only if the sum is nonfinite. The interval checker proves the corrected center equals the sole coordinate at all four inputs. Always halving first would round the least subnormal to zero.

Two more adapted checks use Vector3 arithmetic. For x in [3, 3.000000000000001], y = 4 and z = 0, the length after normalization differs from 1 by at most 2⁻⁴⁰. For x in [1, 2], y in [2, 3] and z = 0, squared distance from the origin stays in [0, 16], sufficient for containment by a radius-4 sphere. The script also calls the fork at sample points. These are expression proofs and runtime tests.

| Local run with Node 26   | Elapsed | Proved | Refuted | Inconclusive |
| ------------------------ | ------: | -----: | ------: | -----------: |
| Interval API             |  5.3 ms |      8 |       2 |            0 |
| Isolated binary64 solver |  27.1 s |      6 |       2 |            2 |

Both checks refuted the original extreme-coordinate cases. This one run measures the ten API checks, including parsing and solver initialization. File generation and fork runtime calls are outside the timers. The solver verifies complete JSDoc fixtures and checks call obligations. The interval API checks expressions directly. Timing and timeouts depend on machine load.

## Open box failures

Run `npm exec -- tsx scripts/audit-three.ts` from the verification directory. The audit verifies a record-valued reference calculation for the three specific segments below, then compares its emitted JavaScript with calls to the actual fork. It prints discrepancies so that fixes can be retested without requiring a known bug to persist. These are runtime reproductions with a bounded reference proof. The general Three.js methods have no such proof.

### A shared center halves the bounding sphere radius

Construct `box = new Box3(new Vector3(), new Vector3(4, 0, 0))`. Passing a fresh sphere to [getBoundingSphere](https://github.com/bhouston/three.js/blob/a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7/src/math/Box3.js#L698) gives center (2, 0, 0) and radius 2. Pass `new Sphere(box.min)` or `new Sphere(box.max)` instead. Both yield radius 1. The result excludes both original endpoints.

The method writes the center into the target before measuring the diagonal. When the center shares an endpoint, the measurement sees a segment of length 2. Computing the radius from the original bounds before writing the center would avoid that dependency.

### A finite point box has an infinite center

Set both x coordinates to `1e308` with all other coordinates zero. Both [Box2.getCenter](https://github.com/bhouston/three.js/blob/a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7/src/math/Box2.js#L189) and [Box3.getCenter](https://github.com/bhouston/three.js/blob/a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7/src/math/Box3.js#L258) return positive infinity on x. Repeating with `-1e308` gives negative infinity. Each box is nonempty and its center should equal its sole point.

The vector sum overflows before multiplication by one half. A repair could halve the operands first when the sum of finite components overflows. Retain the original order for tiny components, since halving a subnormal first can lose it.

## Conditional center writes and defaults (#109)

Run `npm exec -- vitest run tests/callers.test.ts` with the pinned study sources prepared. Five wrapper contracts pass in float64 mode against unmodified fork bodies. These are caller proofs and add no annotations to the fork.

- Four wrappers call `Box2.getCenter` and `Box3.getCenter`, each with an arbitrary target that may alias a bound and with a freshly allocated vector. Under the non-NaN requirements of `isEmpty`, the proofs check target identity or freshness and every coordinate against the entry bounds. Empty boxes yield zero. Otherwise the expected operation is addition followed by multiplication by 0.5, which still permits the overflow above.
- A fifth wrapper checks that `Vector3.clone().set(3, 2)` returns a distinct vector with x set to 3 and the original z. Separate synthetic tests reject a different returned target and a reordered write.

The `Box3.getBoundingSphere` caller stops at the assignment to `target.radius`. The proof does not cover the shared-center bug above. The conditional model requires both arms to return the same object or two scalars. Allocation covers plain numeric constructors and assumes static dispatch, including for `new this.constructor(...)`. Boolean defaults alone do not establish a proof of `Quaternion.setFromEuler`.

## Pairwise alias exploration (#108)

Run `npm run vsc -- explore-aliases scripts/box3-aliases.mjs --budget 64 --gen-tests box3.test.mjs`, then `node --test box3.test.mjs`. Both commands intentionally exit 1 on the pinned fork at `a0914b2f50fd79b16d3fdd4b7f34ac79e87580b7`. The fresh sphere passes. Sharing the center with either endpoint changes the radius from the expected 2 to 1 on the original segment. The fixture snapshots the midpoint and half-distance before the call. It rejects coincident endpoint identities. Four configurations were considered, one excluded by that precondition, and both failures still reproduce after reducing the segment length to 1 and starting radius to 0. Reading the size before writing the center passes both regressions in the adapted test implementation.

This runtime experiment independently reproduces the existing Box3 finding. It adds no formally verified declarations or new bugs.
