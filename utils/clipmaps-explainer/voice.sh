#!/bin/sh
set -eu
: "${REF:=$HOME/Coding/.worktrees/radiance-explainer/utils/radiance-explainer}"
: "${OUT:=$HOME/Coding/OpenSource/three.js-explainers/clipmaps-v2}"
mkdir -p "$OUT/voice/tools"
cp "$REF/tools/vo.js" "$REF/tools/lib.js" "$OUT/voice/tools/"
cp script.json package.json "$OUT/voice/"
export WHISPER_MODEL="${WHISPER_MODEL:-$OUT/../radiance/models/ggml-base.en.bin}"
RADIANCE_EXPLAINER_OUT="$OUT" node "$OUT/voice/tools/vo.js" "$@"
