"""Audit pinned FAST assets and CPU playback, on development coordinates only."""
import hashlib
import json
import pathlib
import sys

import numpy as np
from PIL import Image

root = pathlib.Path(sys.argv[1]).resolve()
assets = {
    'temporal_sampler': ('analysis/temporal/noises.py', 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d', True),
    'temporal_atlas': ('textures/fast/gauss1-ema01-spatio-temporal.png', '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11', False),
    'spatial_atlas': ('textures/fast/gauss1-ema01-spatial.png', '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a', False),
    'gpu_sampler': ('analysis/gpu/harness/FASTNoise.js', '12515a4fe02061e03b64de4d6a1e232becb97300715724ccffe2a34e06816b88', True),
}
for name, (file, expected, normalized) in assets.items():
    data = (root / file).read_bytes()
    if normalized:
        data = data.replace(b'\r\n', b'\n')
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'{name} is not pinned')
sys.path.insert(0, str(root / 'analysis/temporal'))
import noises  # noqa: E402

atlas = np.asarray(Image.open(root / assets['temporal_atlas'][0]).convert('RGB'))
assert atlas.shape == (4096, 256, 3)
x = np.array([0, 3, 127, 64, 99])
y = np.array([0, 127, 3, 64, 85])
frames = (0, 1, 31, 32, 33, 127, 128, 4095, 4096, 4294967295)
checks = 0
for frame in frames:
    t = frame % 32
    cycle = (frame // 32) % 128
    px = (x + 37 * cycle) % 128
    py = (y + 71 * cycle) % 128
    left = atlas[t * 128 + py, px]
    right = atlas[t * 128 + py, px + 128]
    for dims, raw in ((1, left[:, 2][None]), (2, left[:, :2].T),
                      (4, np.vstack((left.T, right[:, 0])))):
        expected = (raw.astype(np.float32) + np.float32(0.5)) / np.float32(256)
        np.testing.assert_array_equal(noises.fast(x, y, frame, dims), expected)
        checks += expected.size
for dims in (1, 2, 4):
    np.testing.assert_array_equal(noises.fast(x, y, 0, dims), noises.fast(x, y, 4096, dims))
    np.testing.assert_array_equal(noises.fast(x, y, 32, dims), noises.fast(x + 37, y + 71, 0, dims))

print(json.dumps({'hashes_sha256': {name: item[1] for name, item in assets.items()},
                  'atlas_shape_height_width_rgb': list(atlas.shape), 'dimensions': [1, 2, 4],
                  'frames': list(frames), 'pixels': int(x.size), 'individual_channel_checks': checks,
                  'verified_32_cycle_shift': [37, 71], 'verified_cycle_repeat_frames': 4096,
                  'scope': 'CPU sampled values checked against atlas pixels and independent index formula; no GPU rendering or quality measurement'}, indent=2))
