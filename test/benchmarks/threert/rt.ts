// node tools/restir/rt.ts <out dir> <bundle.js> <time|-> <frames> <mode> <name>[@scale] ... ; mode: ref:<spp> | live | time
// live: images after `frames` and `frames`+8 frames. time: ms a frame, from the wall time of 2 run lengths (idle GPU, one at a time). Environment passes through.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createInterface } from "node:readline";
import { join, resolve } from "node:path";
const [out, bundle, time, framesS, mode, ...names] = process.argv.slice(2);
const frames = Number(framesS), root = resolve(import.meta.dirname, "../..");
mkdirSync(out, { recursive: true });
const p = spawn(join(root, "renderer/target/release/threert-render"), ["serve"], { cwd: root, stdio: ["pipe", "pipe", "inherit"] });
const lines = createInterface({ input: p.stdout })[Symbol.asyncIterator]();
const job = async (j: object) => { p.stdin.write(JSON.stringify({ game: resolve(bundle), assets: root, room: "local", width: 1280, height: 720, out: join(out, "tmp.png"), ...j }) + "\n"); return JSON.parse((await lines.next()).value); };
console.log((await lines.next()).value);
const t = (n: number) => (time === "-" ? {} : { time: Number(time) + n / 60 });
for (const s of names) {
  const [name, scale = "1"] = s.split("@");
  if (mode.startsWith("ref")) { const r = await job({ id: 1, spp: Number(mode.split(":")[1]), denoise: false, overrides: { native: { clampIndirect: 1e9 } }, hdr: join(out, name + ".a.raw"), ...t(0) }); console.log(name, JSON.stringify(r).slice(0, 400)); continue; }
  const live = { reconstruction: "builtin", scale: Number(scale) };
  if (mode === "live") {
    const a = await job({ id: 1, live: frames, hdr: join(out, name + ".a.raw"), ...live, ...t(0) });
    const b = await job({ id: 2, live: frames + 8, hdr: join(out, name + ".b.raw"), ...live, ...t(8) });
    console.log(name, JSON.stringify({ ok: a.ok && b.ok, error: a.error ?? b.error, scale: a.stats?.scale, reconstruction: a.stats?.reconstruction }));
    continue;
  }
  const wall = async (n: number) => { const r = await job({ id: 3, live: n, ...live, ...(time === "-" ? {} : { time: n / 60 }) }); return r.stats?.timings_ms.total_ms; };
  await wall(30); const w1 = await wall(30), w2 = await wall(130);
  console.log(name, JSON.stringify({ ms: (w2 - w1) / 100 }));
}
p.stdin.end();
