#!/bin/sh
# The three.js checkouts the clips are captured from: tools/builds.sh [<three.js repository>]
# Makes one detached worktree per build below NOISE_EXPLAINER_BUILDS (~/Coding/.worktrees/noise-explainer-builds),
# from the remote REMOTE (bhouston, github.com/bhouston/three.js) of the repository.
#
#   rtssgi-before  231c45210702, the parent of rtssgi-after: one scrolled interleaved gradient noise feeds all three dimensions of a ray
#   rtssgi-after   4f710bafb694 (branch rtssgi-shifted-r3): one R3 point per ray, shifted by three hashed offsets of the pixel
#   ao-before   the merge-base of ao-after and dev: slice rotation and step offset from tables of 6 and 4, indexed by the frame
#   ao-after    6ebdd17dc172 (branch gtao-noise-axes): both advance with the R2 sequence, in GTAO and SSGI
#
# The page imports three.js from src/, so a build needs no `npm install`.

set -eu

REPO=${1:-$PWD}
BUILDS=${NOISE_EXPLAINER_BUILDS:-$HOME/Coding/.worktrees/noise-explainer-builds}
GIT=${GIT:-git-dedup}
REMOTE=${REMOTE:-bhouston}
RTSSGI=4f710bafb694
AO=6ebdd17dc172
FAST=98781c8152e5edef408d9e42c4f2aa7667eab7b7

cd "$REPO"

$GIT fetch -q "$REMOTE" dev:refs/noise-explainer/dev rtssgi-shifted-r3:refs/noise-explainer/rtssgi gtao-noise-axes:refs/noise-explainer/ao fast-blue-noise:refs/noise-explainer/fast

# Keep the two FAST volumes and their license alongside the other inputs.
MASKS=${NOISE_EXPLAINER_OUT:-$HOME/Coding/OpenSource/three.js-explainers/noise}/fast
mkdir -p "$MASKS"
for file in LICENSE.txt gauss1-ema01-spatial.png gauss1-ema01-spatio-temporal.png; do
	$GIT show "$FAST:examples/textures/noises/fast/$file" > "$MASKS/$file"
done

build() {

	if [ -d "$BUILDS/$1" ]; then $GIT -C "$BUILDS/$1" checkout -q --detach "$2"
	else $GIT worktree add -q --detach "$BUILDS/$1" "$2"
	fi

}

# The commit a fix was branched from. Once a fix is in dev there is no "before" left there, and this stops.
before() {

	base=$($GIT merge-base "$1" refs/noise-explainer/dev)

	if [ "$base" = "$($GIT rev-parse "$1^{commit}")" ]; then echo "$1 is already in dev: pin its \"before\" by hand." >&2; exit 1; fi

	echo "$base"

}

AO_BEFORE=$(before $AO)

build rtssgi-before "$RTSSGI^"
build rtssgi-after $RTSSGI
build ao-before "$AO_BEFORE"
build ao-after $AO

for name in rtssgi-before rtssgi-after ao-before ao-after; do echo "$name $($GIT -C "$BUILDS/$name" log -1 --format='%h %s')"; done
