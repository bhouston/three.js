# VerifyScript shorts

The sources of vertical videos of about a minute, one per [case study of VerifyScript](https://verifyscript.org/docs/case-studies), to share on social media. `script.json` holds the narration, `diagrams/<study>.js` draws SVG and times it against the words of the voiceover, and `tools/edit.js` generates a [HyperFrames](https://www.npmjs.com/package/hyperframes) project from them. The scenes that all videos share (cover, function, contracts, reasons, end) are in `shared/scenes.js`, so a diagram holds only what is special about its study. The pipeline is that of the [rendering shorts](https://github.com/bhouston/three.js/pull/348).

```sh
cd utils/verifyscript-shorts && npm ci

node tools/build.js playcanvas            # <output root>/out/playcanvas.mp4 (1080 × 1920, 30 fps) and .srt
node tools/build.js playcanvas --draft    # half the size and frames, to <output root>/out/draft/
node tools/preview.js playcanvas --at 0,5,20   # stills
```

Audio, projects and videos go to the output root, `~/Coding/OpenSource/three.js-explainers/verifyscript` by default (`VERIFYSCRIPT_VIDEOS_OUT`). It needs Node 22, `ffmpeg`, and `whisper-cli` with `ggml-base.en.bin` in `models/` beside the output root. `ELEVENLABS_API_KEY` is read from `.env` in the output root or the folder above it. The narration is recorded again only when its text changes.

## A video

1. The cover: "Formal verification found N bugs in X", with the logo at the bottom. The first frame is the thumbnail.
2. One small function with a bug, its contract, and the input that breaks it. Run `vsc check` and show its real output.
3. The number of functions with a contract, and the three reasons of the homepage.
4. Three bugs and their effects.
5. The logo and the address.

Each scene starts at a phrase of the narration, so the fixed sentences (“Here's one.”, “We write a contract in a comment: …”, “Why bother?” and so on) have to stay as they are.

Numbers come from the case study page. A diagram computes each bug with the code of the project and throws when it does not happen. Colors are those of the site (`C` in `shared/draw.js`), headings are set in its Barlow Condensed (`assets/`, under the Open Font License). Keep what matters between y 200 and 1540: the apps cover the rest.
