"""Development disk-warp probes with identical 8-bit input grids for HSN and FAST."""
import hashlib
import importlib.util
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

STARTS = (0, 8, 16, 24)
AGES = (1, 2, 4, 8)
N = 128


def probes(u):
    # Standard uniform-disk polar map; u is promoted to float64 after quantization.
    x = np.sqrt(u[0]) * np.cos(2 * np.pi * u[1])
    return np.stack((x, x * x, x > 0.3))


def discrete_truth():
    # Exact quadrature over the Cartesian 256 x 256 grid of quantized inputs.
    q = (np.arange(256, dtype=np.float64) + 0.5) / 256
    u, v = np.meshgrid(q, q, indexing='ij')
    return probes((u, v)).mean(axis=(1, 2))


def main(root):
    root = pathlib.Path(root).resolve()
    source = root / 'analysis/temporal/noises.py'
    asset = root / 'textures/fast/gauss1-ema01-spatio-temporal.png'
    noise_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
    fast_sha = hashlib.sha256(asset.read_bytes()).hexdigest()
    if noise_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' or fast_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
        raise ValueError('HSN sampler or FAST atlas differs from pinned revision')
    spec = importlib.util.spec_from_file_location('pinned_hsn_noises', source)
    noises = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(noises)
    y, x = np.mgrid[:N, :N]
    truth = discrete_truth()
    rows = []
    for sampler in ('hsn', 'fast'):
        # FAST is one deterministic atlas; its windows are not independent realizations.
        for seed in (range(1, 5) if sampler == 'hsn' else (None,)):
            for start in STARTS:
                acc = np.zeros((3, N, N), dtype=np.float64)
                weight = 0.0
                for age in range(1, max(AGES) + 1):
                    frame = start + age - 1
                    if sampler == 'hsn':
                        raw = noises.hsn(x, y, frame, 2, seed=seed)
                        u = (np.floor(raw * 256).astype(np.float64) + .5) / 256
                    else:
                        u = noises.fast(x, y, frame, 2).astype(np.float64)
                    acc = .9 * acc + .1 * probes(u)
                    weight = .9 * weight + .1
                    if age in AGES:
                        error = acc / weight - truth[:, None, None]
                        result = gaussian_filter(error, (0, 1, 1), mode='wrap', truncate=4)
                        rmse = np.sqrt(np.mean(result ** 2, axis=(1, 2)))
                        rows.append(dict(sampler=sampler, seed=seed, start=start, frames=age,
                                         rmse=dict(zip(('disk_x', 'disk_x_squared', 'disk_x_gt_0.3'), rmse.tolist()))))
    return dict(hsn_commit='2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45', sampler_sha256=noise_sha,
                fast_sha256=fast_sha, size=N, hsn_seeds=[1, 2, 3, 4], starts=list(STARTS),
                ema_alpha=.1, sigma=1, gaussian_truncate=4, boundary='periodic',
                quantization='8-bit bin centers for both inputs',
                truth='uniform Cartesian grid over all 256 x 256 input bin centers',
                integrands=['disk_x', 'disk_x_squared', 'disk_x_gt_0.3'], truth_values=truth.tolist(), results=rows)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Expected path to pinned HSN checkout')
    print(json.dumps(main(sys.argv[1]), indent=2, allow_nan=False))
