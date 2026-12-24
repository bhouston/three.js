// Port of webgpu_lights_restir "Original Room": 36 moving emissive lamps, a rotating knot, one spot light.
import { BoxGeometry, Color, CylinderGeometry, IcosahedronGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, SkyColor, SphereGeometry, SpotLight, TorusGeometry, TorusKnotGeometry } from "@threert/scene";
import { defineGame } from "@threert/gameplay";

const lamps: Mesh[] = [];
let knot: Mesh;
function pose(t: number) {
  lamps.forEach((l, i) => {
    const a = i * 2.4 + t * (0.15 + (i % 5) * 0.05) * (i % 2 ? 1 : -1);
    l.position.set(Math.cos(a) * (1.5 + (i % 7) * 0.55), 0.6 + (i % 9) * 0.45 + Math.sin(t + i) * 0.2, Math.sin(a) * (2 + (i % 6) * 0.9) - 1);
    l.rotation.set(t * 0.5 + i, t * 0.3 + i, 0);
  });
  knot.rotation.set(t * 0.3, t * 0.5, 0);
}
function setup() {
  lamps.length = 0;
  const scene = new Scene();
  scene.environment = new SkyColor(0x000000, 0);
  const add = (g: any, m: MeshStandardMaterial, x: number, y: number, z: number, name: string) => { const o = new Mesh(g, m); o.name = name; o.position.set(x, y, z); scene.add(o); return o; };
  const mat = (name: string, color: number, roughness: number, metalness = 0) => new MeshStandardMaterial({ name, color, roughness, metalness });
  const wall = (n: string, w: number, h: number, c: number, r: number, x: number, y: number, z: number, rx: number, ry: number) => add(new PlaneGeometry(w, h), mat(n, c, r), x, y, z, n).rotation.set(rx, ry, 0);
  const P = Math.PI;
  wall("floor", 12, 16, 0x9a9a9a, 0.15, 0, 0, 0, -P / 2, 0);
  wall("ceiling", 12, 16, 0xdddddd, 0.9, 0, 5, 0, P / 2, 0);
  wall("back", 12, 5, 0xdddddd, 0.9, 0, 2.5, -8, 0, 0);
  wall("front", 12, 5, 0xdddddd, 0.9, 0, 2.5, 8, 0, P);
  wall("left", 16, 5, 0xc04030, 0.9, -6, 2.5, 0, 0, P / 2);
  wall("right", 16, 5, 0x3060b0, 0.9, 6, 2.5, 0, 0, -P / 2);
  const col = new CylinderGeometry(0.35, 0.35, 5, 48), colM = mat("column", 0xe8e0d0, 0.7);
  for (const x of [-4, 4]) for (const z of [-5, -1.5, 2]) add(col, colM, x, 2.5, z, `col${x}_${z}`);
  const ped = new BoxGeometry(1, 0.8, 1), pedM = mat("pedestal", 0xcccccc, 0.6), sph = new SphereGeometry(0.55, 64, 32);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 1.7;
    add(ped, pedM, x, 0.4, -3, `ped${i}`);
    add(sph, mat(`gold${i}`, 0xf0d0a0, 0.05 + i * 0.2, 1), x, 1.35, -3, `ball${i}`);
  }
  knot = add(new TorusKnotGeometry(0.6, 0.2, 160, 24), mat("knot", 0xffffff, 0.5), 0, 1.3, 0.3, "knot");
  const gs = [new IcosahedronGeometry(0.12, 1), new BoxGeometry(0.08, 0.7, 0.08), new TorusGeometry(0.16, 0.04, 6, 16)];
  for (let i = 0; i < 36; i++) lamps.push(add(gs[i % 3], new MeshStandardMaterial({ name: `lamp${i}`, color: 0x000000, emissive: new Color().setHSL((i * 0.618) % 1, 1, 0.5), emissiveIntensity: 8 }), 0, 0, 0, `lamp${i}`));
  const spot = new SpotLight(0xfff0dd, 80, 0, 0.35, 0.5);
  spot.name = "spot"; spot.position.set(3.5, 4.8, 3); spot.target!.position.set(-2.5, 0, -2);
  scene.add(spot); scene.add(spot.target!);
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 60);
  camera.name = "camera"; camera.position.set(0, 2.6, 7.4); camera.lookAt(0, 1.4, 0);
  camera.setManualExposure(-Math.log2(1.6));
  scene.add(camera);
  pose(0);
  return { scene, camera, options: { name: "restir-room" } };
}
export default defineGame<{}>({ state: {}, setup, handlers: {}, frame: (f) => pose(f.time) } as any);
