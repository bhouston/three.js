#!/bin/sh
# The three.js checkouts the clips are captured from: tools/builds.sh [<three.js repository>]
# Makes one worktree per build below NOISE_EXPLAINER_BUILDS (~/Coding/.worktrees/noise-explainer-builds),
# from mrdoob/three.js `dev` and the heads of its pull requests. Run it again to move them to the current heads.
#
#   dev             mrdoob/three.js dev
#   pr35986         TAAUNode: Weight the current frame by sample coverage
#   pr35987         TextureNode: Add a textureBias context
#   pr35989-before  what PR 35989 builds on: PR 35988 and PR 35986, the parent of its last commit
#   pr35989         TAAUNode: Accumulate a per-pixel sample weight
#   all             PR 35989 (with 35986 and 35988) merged with PR 35985 and PR 35987
#
# The page imports three.js from src/, so a build needs no `npm install`.

set -eu

REPO=${1:-$PWD}
BUILDS=${NOISE_EXPLAINER_BUILDS:-$HOME/Coding/.worktrees/noise-explainer-builds}
GIT=${GIT:-git}
UPSTREAM=https://github.com/mrdoob/three.js.git

cd "$REPO"

$GIT fetch -q "$UPSTREAM" dev:refs/noise-explainer/dev
for n in 35985 35986 35987 35989; do $GIT fetch -q "$UPSTREAM" "pull/$n/head:refs/noise-explainer/pr$n"; done

build() {

	if [ -d "$BUILDS/$1" ]; then $GIT -C "$BUILDS/$1" checkout -q --detach "$2"
	else $GIT worktree add -q --detach "$BUILDS/$1" "$2"
	fi

}

build dev refs/noise-explainer/dev
build pr35986 refs/noise-explainer/pr35986
build pr35987 refs/noise-explainer/pr35987
build pr35989-before refs/noise-explainer/pr35989~1
build pr35989 refs/noise-explainer/pr35989
build all refs/noise-explainer/pr35989

# the two pull requests that remain merge cleanly but for the screenshot of the example, which several of them replace
merge() { $GIT -C "$BUILDS/all" -c user.name=noise-explainer -c user.email=noise-explainer@localhost "$@"; }
SHOT=examples/screenshots/webgpu_upscaling_taau.jpg

merge merge -q --no-edit refs/noise-explainer/pr35985
merge merge -q --no-edit refs/noise-explainer/pr35987 || { merge checkout --ours $SHOT && merge add $SHOT && merge commit -q --no-edit; }

for name in dev pr35986 pr35987 pr35989-before pr35989 all; do echo "$name $($GIT -C "$BUILDS/$name" log -1 --format='%h %s')"; done
