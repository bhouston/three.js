import { Box3 } from '../../src/math/Box3.js';
import { Sphere } from '../../src/math/Sphere.js';
import { Vector3 } from '../../src/math/Vector3.js';

export function create() {
  return { box: new Box3(new Vector3(), new Vector3(4, 0, 0)), target: new Sphere() };
}

export function requires({ box }) {
  return box.min !== box.max && !box.isEmpty();
}

export function snapshot({ box }) {
  return { center: box.min.clone().add(box.max).multiplyScalar(0.5), radius: box.min.distanceTo(box.max) * 0.5 };
}

export function invoke({ box, target }) {
  return box.getBoundingSphere(target);
}

export function check(before, { target }, result) {
  return result === target && target.center.equals(before.center) && target.radius === before.radius;
}
