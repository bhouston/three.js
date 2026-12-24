// node tools/restir/pr.ts <out dir> <scene.ts> <name> "<query>" [...more name/query pairs]
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { launch, pagesDir, root, serve } from "../three/browser.ts";
const [out, src, ...pairs] = process.argv.slice(2);
const T = process.env.THREE_DIR!, B = process.env.BVH_DIR!;
mkdirSync(pagesDir, { recursive: true }); mkdirSync(out, { recursive: true });
const id = "restir-" + basename(src, ".ts");
const r = await build({
  stdin: { contents: `import mod from ${JSON.stringify(resolve(src))}; import { run } from ${JSON.stringify(join(root, "tools/restir/page.ts"))}; run(mod);`, resolveDir: root },
  bundle: true, format: "esm", platform: "browser", target: "esnext", write: false, logLevel: "error", nodePaths: [join(root, "node_modules")],
  plugins: [{ name: "alias", setup(b) {
    b.onResolve({ filter: /^three(\/|$)/ }, (a) => ({ path: a.path === "three" ? join(T, "src/Three.js") : a.path === "three/webgpu" ? join(T, "src/Three.WebGPU.js") : a.path === "three/tsl" ? join(T, "src/Three.TSL.js") : join(T, "examples/jsm", a.path.replace("three/addons/", "")) }));
    b.onResolve({ filter: /^three-mesh-bvh/ }, (a) => ({ path: join(B, "node_modules/three-mesh-bvh/src", a.path.endsWith("webgpu") ? "webgpu/index.js" : "index.js") }));
  } }],
});
writeFileSync(join(pagesDir, id + ".js"), r.outputFiles[0].text);
writeFileSync(join(pagesDir, id + ".html"), `<!doctype html><meta charset="utf-8"><body><script type="module" src="./${id}.js"></script>`);
const { server, origin } = await serve();
const br = await launch((l) => { if (!/log verbose/.test(l)) console.error(l.slice(0, 400)); });
try {
  for (let i = 0; i < pairs.length; i += 2) {
    const x = await br.run(`${origin}/out/three/pages/${id}.html?${pairs[i + 1]}`, 300_000);
    if (!x.ok) { console.log(pairs[i], "FAILED", x.error); continue; }
    for (const s of ["a", "b"]) writeFileSync(join(out, `${pairs[i]}.${s}.raw`), Buffer.from(x[s], "base64"));
    console.log(JSON.stringify({ name: pairs[i], adapter: x.adapter, lights: x.lights, ms: x.ms, frames: x.count, firstMs: x.firstMs, curve: x.curve ?? undefined }));
  }
} finally { br.close(); server.close(); }
