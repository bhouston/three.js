/// <reference lib="dom" />
// Runs a ThreeRT scene through three.js PR 412 (ReSTIRNode), composed as webgpu_lights_restir composes it.
// ?scale (resolution), ?down (lighting downsample level), ?frames, ?gap, ?seconds (throughput)
import * as THREE from "three/webgpu";
import { pass, mrt, normalView, diffuseColor, metalness, roughness, sample, screenUV, packNormalToOctahedral, unpackOctahedralToNormal, vec2, vec3, vec4, velocity, velocityViewZ, builtinIndirectDiffuseContext, builtinIndirectSpecularContext } from "three/tsl";
import { ReSTIRScene } from "three/addons/lighting/restir/ReSTIRScene.js";
import { restir } from "three/addons/lighting/restir/ReSTIRNode.js";
import { depthAwareDownsample } from "three/addons/tsl/display/DepthAwareDownsampleNode.js";
import { temporalReproject } from "three/addons/tsl/display/TemporalReprojectNode.js";
import { recurrentDenoise } from "three/addons/tsl/display/RecurrentDenoiseNode.js";
import { taau } from "three/addons/tsl/display/TAAUNode.js";
import { defineGame, installNodeHost } from "@threert/gameplay";
import { ThreeEngine } from "../three/engine.ts";

const b64 = (a: Float32Array) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };

export async function run(mod: any): Promise<void> {
  const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
  const R: any = { ok: false };
  try {
    const W = 1280, H = 720;
    const renderer: any = new THREE.WebGPURenderer();
    document.body.appendChild(renderer.domElement);
    await renderer.init();
    const device = renderer.backend.device;
    device.addEventListener("uncapturederror", (e: any) => console.error("GPU", e.error.message));
    R.adapter = `${device.adapterInfo?.vendor} ${device.adapterInfo?.architecture}`;
    renderer._animation.stop();
    renderer.setPixelRatio(1);
    renderer.setSize(W, H);
    const engine: any = new ThreeEngine({ pmrem: { fromEquirectangular: () => ({ texture: null }) }, maxAnisotropy: 1, makeSky: () => new THREE.Mesh() } as any);
    const isGame = typeof mod !== "function";
    const host = installNodeHost(isGame ? mod : defineGame({ state: {}, setup: () => mod(), handlers: {} } as any), engine);
    host.setup("local");
    await engine.ready();
    engine.prepare({ width: W, height: H, autoLights: 0 });
    const { scene, activeCamera: camera } = engine;
    const k = 2 ** -engine.cameraDesc.exposure.ev100;
    // physical units -> exposed units: the clamps of the PR are absolute
    const seen = new Set<any>();
    scene.traverse((o: any) => {
      if (o.isLight) { o.castShadow = false; o.intensity = o.isRectAreaLight ? 0 : o.intensity * k; o.layers.set(1); } // the rect light's visible card emits instead
      if (o.isMesh && !seen.has(o.material)) { seen.add(o.material); if (o.material.isMeshBasicMaterial) o.material.color.multiplyScalar(k); else o.material.emissiveIntensity *= k; }
    });
    const sky = engine.envDesc?.sky;
    scene.environment = null;
    scene.background = new THREE.Color(0, 0, 0);
    if (sky?.type === "color") scene.background.setRGB(sky.color[0], sky.color[1], sky.color[2]).multiplyScalar(sky.intensity * k);
    const rs: any = new ReSTIRScene(scene);
    await rs.init();
    R.lights = rs.lightCount;
    if (q.has("clamp")) rs.maxIrradiance.value = num("clamp", 100);
    if (q.has("cell")) rs.cellSize.value = num("cell", 0.1);

    const scale = num("scale", 1);
    const pre: any = pass(scene, camera);
    pre.transparent = false;
    pre.setMRT(mrt({ output: packNormalToOctahedral(normalView), albedo: diffuseColor, metalrough: vec2(metalness, roughness), velocity: vec3(velocity, velocityViewZ) } as any));
    const nt = pre.getTexture("output"); nt.format = THREE.RGFormat; nt.minFilter = nt.magFilter = THREE.NearestFilter;
    const mt = pre.getTexture("metalrough"); mt.type = THREE.UnsignedByteType; mt.format = THREE.RGFormat;
    const at = pre.getTexture("albedo"); at.type = THREE.UnsignedByteType; at.format = THREE.RGBAFormat;
    pre.getTexture("velocity").format = THREE.RGBAFormat;
    const pd = pre.getTextureNode("depth"), pv = pre.getTextureNode("velocity");
    const ds: any = depthAwareDownsample(pd, { normal: pre.getTextureNode(), albedo: pre.getTextureNode("albedo"), metalrough: pre.getTextureNode("metalrough"), velocity: pv } as any);
    ds.level = 0; // starting above 0 copies textures of mismatched formats, so switch after the first frames like the example
    const gd = ds.getTextureNode("depth"), gn = ds.getTextureNode("normal"), gm = ds.getTextureNode("metalrough"), gv = ds.getTextureNode("velocity");
    const normalDecode = (v: any) => unpackOctahedralToNormal(v.rg);
    const sn: any = sample((uv: any) => normalDecode(gn.sample(uv)));
    const node: any = restir(rs, { depth: gd, normal: gn, color: ds.getTextureNode("albedo"), metalRoughness: gm, velocity: gv } as any, camera);
    if (q.get("reuse") === "0") { node.temporalReuse.value = false; node.spatialReuse.value = false; }
    const diffuse = node.getDiffuseNode(), specular = node.getSpecularNode(), hitDistance = node.getHitDistanceNode();
    const dt: any = temporalReproject(diffuse, gd, gn, gv, camera, { mode: "diffuse", accumulate: false, normalDecode } as any);
    const dd: any = recurrentDenoise(dt, camera, { depth: gd, normal: sn, raw: diffuse, mode: "diffuse", accumulate: true } as any);
    dt.setHistoryTexture(dd);
    const st: any = temporalReproject(specular, gd, gn, gv, camera, { mode: "specular", accumulate: false, normalDecode, hitDistance } as any);
    const sd: any = recurrentDenoise(st, camera, { depth: gd, normal: sn, raw: specular, hitDistance, metalRoughness: gm, mode: "specular", accumulate: true } as any);
    sd.lumaPhi.value = 0.75; sd.depthPhi.value = 20; sd.normalPhi.value = 0.3; sd.radius.value = num("specularRadius", 1.5); sd.strength.value = 0.725;
    st.setHistoryTexture(sd);
    for (const n of [dt, st]) { n.maxFrames.value = num("history", 12); n.clampIntensity.value = 0; }
    for (const n of [dt, dd, st, sd]) n.flickerSuppression.value = 0;
    const beautyPass: any = pass(scene, camera);
    beautyPass.contextNode = builtinIndirectSpecularContext(sd.getTextureNode().sample(screenUV), builtinIndirectDiffuseContext(dd.getTextureNode().sample(screenUV)) as any);
    const beauty: any = taau(beautyPass.getTextureNode(), pd, pv, camera);
    beauty.useMotionDepthTest = true; beauty.depthThreshold = -1;
    pre.setResolutionScale(scale); beautyPass.setResolutionScale(scale);

    const pipeline: any = new THREE.RenderPipeline(renderer);
    pipeline.outputColorTransform = false;
    const outputs: any = { beauty, raw: vec4(diffuse.rgb, 1), denoised: vec4(dd.getTextureNode().rgb, 1), pass: beautyPass.getTextureNode(), // the diffuse stages while the whole pipeline runs
      stageRaw: vec4(diffuse.rgb.add(beauty.rgb.mul(0)), 1), stageReproject: vec4(dt.getTextureNode().rgb.add(beauty.rgb.mul(0)), 1), stageDenoised: vec4(dd.getTextureNode().rgb.add(beauty.rgb.mul(0)), 1), stageWeight: vec4(dt.getFrameWeightNode().rrr.add(beauty.rgb.mul(0)), 1) };
    pipeline.outputNode = outputs[q.get("output") ?? "beauty"]; // the part of the pipeline to capture
    renderer.toneMapping = THREE.NoToneMapping;
    const rt = new THREE.RenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false });
    let ticks = 0;
    let warm = true;
    const draw = () => {
      if (isGame && !warm) host.frame(1 / 60, ++ticks * 1000 / 60);
      renderer._nodes.nodeFrame.update();
      renderer.setRenderTarget(rt); pipeline.render(); renderer.setRenderTarget(null);
    };
    const grab = async () => { const p = (await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H)) as Float32Array; const o = new Float32Array(W * H * 3); for (let i = 0; i < W * H; i++) { o[3 * i] = p[4 * i]; o[3 * i + 1] = p[4 * i + 1]; o[3 * i + 2] = p[4 * i + 2]; } return b64(o); };
    const done = () => device.queue.onSubmittedWorkDone();
    const frames = num("frames", 64), gap = num("gap", 8);
    if (num("down", 0) > 0) {
      draw(); draw(); await done();
      ds.level = num("down", 0); pipeline.needsUpdate = true;
      for (const n of [node, dt, st, dd, sd, beauty]) n.setSize(1, 1);
    }
    warm = false;
    const t0 = performance.now(); 
    const curve = q.has("curve") ? [] as number[][] : null; // mean luminance after 1, 2, 4... frames
    for (let i = 0; i < frames; i++) {
      draw(); if (i % 4 === 3) await done();
      if (curve && Math.log2(i + 1) % 1 === 0) { const p = (await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H)) as Float32Array; let m = 0; for (let j = 0; j < W * H; j++) m += Math.min(1e3, 0.2126 * p[4 * j] + 0.7152 * p[4 * j + 1] + 0.0722 * p[4 * j + 2]); curve.push([i + 1, +(m / W / H).toFixed(4)]); }
    }
    R.curve = curve;
    await done(); R.firstMs = performance.now() - t0;
    R.a = await grab();
    for (let i = 0; i < gap; i++) draw();
    R.b = await grab();
    const sec = num("seconds", 0);
    if (sec > 0) {
      for (let i = 0; i < 30; i++) { draw(); if (i % 4 === 3) await done(); }
      await done();
      let inflight = 0, count = 0; const s = performance.now();
      while (performance.now() - s < sec * 1000) { draw(); inflight++; const p = done().then(() => { inflight--; count++; }); if (inflight >= 3) await p; }
      await done();
      R.ms = (performance.now() - s) / count; R.count = count;
    }
    R.ok = true;
  } catch (e: any) { R.error = `${e.message}\n${e.stack}`; }
  (window as any).__result = R;
}
