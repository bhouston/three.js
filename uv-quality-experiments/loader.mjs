import { pathToFileURL } from 'node:url';
import { resolve as resolvePath } from 'node:path';
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return nextResolve(pathToFileURL(resolvePath(process.cwd(), 'three.js/src/Three.js')).href, context);
  return nextResolve(specifier, context);
}
