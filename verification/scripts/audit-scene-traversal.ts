// Stop at the first repeated visit rather than intentionally exhausting the stack.
const source = new URL('../../src/core/Object3D.js', import.meta.url);
const { Object3D } = await import(source.href);
const a = new Object3D();
const b = new Object3D();
a.add(b);
b.add(a);
const path: string[] = [];
const repeat = new Error('Repeated visit');
try {
  a.traverse((node: unknown) => {
    const name = node === a ? 'a' : 'b';
    path.push(name);
    if (path.length > 2) throw repeat;
  });
} catch (error) {
  if (error !== repeat) throw error;
}
console.log(JSON.stringify({ cycle: a.parent === b && b.parent === a, path }));
