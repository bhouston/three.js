# Explainer video: sampling noise in real-time rendering

The sources of a video on the random numbers behind stochastic screen-space effects (ambient occlusion, global illumination, reflections): Monte Carlo integration, hash functions (pcg4d, Jarzynski and Olano 2020), interleaved gradient noise (Jimenez 2014), Kronecker sequences with the golden ratio and Roberts' R sequences, and the three ways a setup fails: across dimensions, across pixels and across frames.

The pipeline is that of `utils/taau-explainer` (bhouston/three.js#329): the narration is `script.json`, each of its segments has a module in `diagrams/` that draws SVG, places captured clips and times both against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. Nothing is timed by hand.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.
- `shared/noise.js`: every noise of the video on the CPU, so a diagram draws computed points, not sketched ones. `node shared/noise.js` checks it.

Nothing a tool writes lands in the repository. Audio, clips, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/noise` by default; set `NOISE_EXPLAINER_OUT` to change it.

```sh
cd utils/noise-explainer && npm install

node tools/build.js --draft     # 960 × 540, 15 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4
node tools/preview.js gold-2 --cues "largest gap|three gap"   # stills of one segment
```

It needs Node 22, `ffmpeg`, Google Chrome (clips are captured on the real GPU), and `whisper-cli` with `ggml-base.en.bin` in `<output root>/models/`. With `ELEVENLABS_API_KEY` in `.env` of the output root or the folder above it, `tools/vo.js` records the narration.
